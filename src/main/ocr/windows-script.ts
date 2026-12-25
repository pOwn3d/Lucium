// The program Windows PowerShell 5.1 (part of Windows) runs to read an image with Windows.Media.Ocr: no file, no network, nothing added to the
// system. Same two lines in and one line out as the macOS helper (native/ocr-vision/main.swift); the text travels in base64, so that no console
// code page touches its accents. An image larger than the engine takes (MaxImageDimension) is scaled down.

export const WINDOWS_OCR_SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Say($line) { [Console]::Out.WriteLine($line) }
try {
  $first = [Console]::In.ReadLine() -split ' '
  $language = $first[0]
  $boxes = $first.Count -gt 1 -and $first[1] -eq 'boxes'
  $bytes = [Convert]::FromBase64String([Console]::In.ReadLine())
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' } | Select-Object -First 1
  function Wait-For($operation, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    $task.Wait() | Out-Null
    $task.Result
  }
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($language))
  if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
  if ($null -eq $engine) { Say 'error no-language'; exit 0 }
  # Over white, as the macOS helper does: black letters on a transparent ground would otherwise be read over black.
  Add-Type -AssemblyName System.Drawing
  $source = [System.Drawing.Image]::FromStream([System.IO.MemoryStream]::new($bytes))
  $canvas = [System.Drawing.Bitmap]::new($source.Width, $source.Height)
  $graphics = [System.Drawing.Graphics]::FromImage($canvas)
  $graphics.Clear([System.Drawing.Color]::White)
  $graphics.DrawImage($source, 0, 0, $source.Width, $source.Height)
  $flat = [System.IO.MemoryStream]::new()
  $canvas.Save($flat, [System.Drawing.Imaging.ImageFormat]::Png)
  $flat.Position = 0
  $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($flat)
  $decoder = Wait-For ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $transform = [Windows.Graphics.Imaging.BitmapTransform]::new()
  $largest = [Math]::Max($decoder.PixelWidth, $decoder.PixelHeight)
  $limit = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  if ($largest -gt $limit) {
    $transform.ScaledWidth = [uint32][Math]::Max(1, [Math]::Floor($decoder.PixelWidth * $limit / $largest))
    $transform.ScaledHeight = [uint32][Math]::Max(1, [Math]::Floor($decoder.PixelHeight * $limit / $largest))
  }
  $bitmap = Wait-For ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $transform, [Windows.Graphics.Imaging.ExifOrientationMode]::IgnoreExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Wait-For ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  if ($boxes) {
    # Each line with its place as shares of the picture that was read (the union of its words' rectangles, in the pixels of that bitmap).
    $lines = @($result.Lines | ForEach-Object {
      $rects = @($_.Words | ForEach-Object { $_.BoundingRect })
      $left = ($rects | ForEach-Object { $_.X } | Measure-Object -Minimum).Minimum
      $top = ($rects | ForEach-Object { $_.Y } | Measure-Object -Minimum).Minimum
      $right = ($rects | ForEach-Object { $_.X + $_.Width } | Measure-Object -Maximum).Maximum
      $bottom = ($rects | ForEach-Object { $_.Y + $_.Height } | Measure-Object -Maximum).Maximum
      , @($_.Text, ($left / $bitmap.PixelWidth), ($top / $bitmap.PixelHeight), (($right - $left) / $bitmap.PixelWidth), (($bottom - $top) / $bitmap.PixelHeight))
    })
    $json = ConvertTo-Json -InputObject $lines -Compress -Depth 3
    Say ('boxes ' + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($json)))
  } else {
    $text = ($result.Lines | ForEach-Object { $_.Text }) -join [string][char]10
    Say ('text ' + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($text)))
  }
} catch {
  Say 'error failed'
}
`

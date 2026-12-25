// The program Windows PowerShell 5.1 runs for a scanned PDF: Windows.Data.Pdf draws a page and Windows.Media.Ocr reads it, both parts of Windows,
// with no file and no network. The request on the first line (`pdf-check`, or `pdf-page <index> <language>`), the document in base64 on the
// second; one line out, as the macOS helper answers (native/ocr-vision/pdf.swift), except that Windows gives no confidence.

export const WINDOWS_PDF_SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Say($line) { [Console]::Out.WriteLine($line) }
try {
  $first = [Console]::In.ReadLine() -split ' '
  $bytes = [Convert]::FromBase64String([Console]::In.ReadLine())
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
  $asTask = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' } | Select-Object -First 1
  $asAction = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
  function Wait-For($operation, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    $task.Wait() | Out-Null
    $task.Result
  }
  $source = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([System.IO.MemoryStream]::new($bytes))
  try {
    $document = Wait-For ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($source)) ([Windows.Data.Pdf.PdfDocument])
  } catch {
    # 0x8007052B, a wrong password: the document asks for one.
    if ($_.Exception.GetBaseException().HResult -eq -2147023573) { Say 'error locked' } else { Say 'error invalid' }
    exit 0
  }
  if ($first[0] -eq 'pdf-check') { Say ('pdf ' + $document.PageCount + ' 0'); exit 0 }
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($first[2]))
  if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
  if ($null -eq $engine) { Say 'error no-language'; exit 0 }
  $page = $document.GetPage([uint32]$first[1])
  $largest = [Math]::Max($page.Size.Width, $page.Size.Height)
  $scale = [Math]::Min(3000, [Windows.Media.Ocr.OcrEngine]::MaxImageDimension) / $largest
  $options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
  $options.DestinationWidth = [uint32][Math]::Max(1, [Math]::Floor($page.Size.Width * $scale))
  $options.DestinationHeight = [uint32][Math]::Max(1, [Math]::Floor($page.Size.Height * $scale))
  $drawn = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  $asAction.Invoke($null, @($page.RenderToStreamAsync($drawn, $options))).Wait() | Out-Null
  $drawn.Seek(0)
  $decoder = Wait-For ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($drawn)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Wait-For ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Wait-For ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $text = ($result.Lines | ForEach-Object { $_.Text }) -join [string][char]10
  Say ('page 100 - ' + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($text)))
} catch {
  Say 'error failed'
}
`

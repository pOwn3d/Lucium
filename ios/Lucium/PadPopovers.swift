import CoreImage.CIFilterBuiltins
import LuciumKit
import SwiftUI

/// The popovers of the iPad (board IP04): spaces, share and downloads, each attached to its button and never taller than the screen.

/// The spaces, with how many tabs each holds (nothing is counted for a locked one), and the two ways to manage them.
struct SpacesPopover: View {
    @Bindable var model: BrowserModel
    let close: () -> Void

    var body: some View {
        List {
            Section {
                ForEach(model.spaces) { space in row(space) }
            }
            Section {
                Button("spaces.new.space") { close(); model.spacesSheetShown = true }
                Button("spaces.manage") { close(); model.spacesSheetShown = true }
                Button("spaces.private.new") { close(); model.newPrivateTab() }
            }
        }
        .frame(width: 330)
        .frame(minHeight: 340, maxHeight: 560)
    }

    private func row(_ space: Space) -> some View {
        let active = space.id == model.activeSpace.id
        return Button { close(); model.selectSpace(space.id) } label: {
            HStack(spacing: Gap.m) {
                SpacePastille(space: space, colors: model.colors(of: space), size: 30)
                VStack(alignment: .leading, spacing: Gap.hair) {
                    Text(verbatim: space.name).foregroundStyle(Color.primary)
                    if model.lock?.covers(space: space.id) != true {
                        Text("folder.tabs \(model.state.tabs(in: space.id).count)").font(.footnote).foregroundStyle(.secondaryText)
                    }
                }
                Spacer()
                if active { IconView(.check, size: 18).foregroundStyle(.accentText) }
            }
            .frame(minHeight: 44)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(active ? .isSelected : [])
    }
}

/// The button of the toolbar that opens the share popover: what Lucium does with the address, then the system's own sheet.
struct SharePopoverButton: View {
    @Bindable var model: BrowserModel
    @State private var shown = false
    @State private var showsCode = false

    var body: some View {
        ChromeButton(icon: .link, label: "page.share", enabled: model.shareURL != nil) { showsCode = false; shown = true }
            .background(shown ? AnyShapeStyle(.accentFill.opacity(0.14)) : AnyShapeStyle(Color.clear), in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
            .popover(isPresented: $shown) {
                if let url = model.shareURL { content(url) }
            }
    }

    private func content(_ url: URL) -> some View {
        VStack(alignment: .leading, spacing: Gap.s) {
            Text("page.share").font(.headline).accessibilityAddTraits(.isHeader)
            HostText(host: AddressResolver.host(of: url.absoluteString)).font(.footnote).foregroundStyle(.secondaryText)
            if showsCode {
                QRCodeImage(text: url.absoluteString)
                    .frame(width: 240, height: 240)
                    .padding(Gap.l)
                    .background(Color.qrPaper, in: RoundedRectangle(cornerRadius: Radius.l))
                    .frame(maxWidth: .infinity)
            } else {
                action("share.copy-address") { UIPasteboard.general.string = url.absoluteString; shown = false }
                action("share.copy-markdown") { UIPasteboard.general.string = PageShare.markdownLink(title: model.pageTitle, url: url); shown = false }
                action("share.qr") { showsCode = true }
                Divider()
                ShareLink(item: url, subject: Text(verbatim: model.pageTitle)) { Text("share.more").frame(maxWidth: .infinity, minHeight: 44, alignment: .leading) }
            }
        }
        .padding(Gap.l)
        .frame(width: 360)
    }

    private func action(_ title: LocalizedStringKey, _ run: @escaping () -> Void) -> some View {
        Button(action: run) { Text(title).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(Rectangle()) }
            .buttonStyle(.plain)
    }
}

/// A QR code made on the device (nothing is sent), black on white.
struct QRCodeImage: View {
    let text: String

    static func render(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        guard let output = filter.outputImage, let image = CIContext().createCGImage(output, from: output.extent) else { return nil }
        return UIImage(cgImage: image)
    }

    var body: some View {
        if let image = Self.render(text) {
            Image(uiImage: image).interpolation(.none).resizable().scaledToFit().accessibilityLabel(Text("share.qr"))
        } else {
            Text("share.qr.failed").font(.footnote)
        }
    }
}

/// The button of the toolbar that opens the downloads. The keyboard and the menus open the same popover (`downloads.sheetShown`).
struct DownloadsPopoverButton: View {
    @Bindable var model: BrowserModel

    var body: some View {
        let shown = model.downloads.sheetShown
        ChromeButton(icon: .download, label: "page.downloads") { model.downloads.sheetShown = true }
            .background(shown ? AnyShapeStyle(.accentFill.opacity(0.14)) : AnyShapeStyle(Color.clear), in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
            .downloadsPopover(model)
    }
}

extension View {
    /// The downloads of the iPad, in a popover on the control that shows them (`downloads.sheetShown`).
    func downloadsPopover(_ model: BrowserModel) -> some View {
        popover(isPresented: Binding(get: { model.downloads.sheetShown && model.usesSidebar }, set: { model.downloads.sheetShown = $0 })) {
            DownloadsSheet(downloads: model.downloads).frame(width: 370).frame(minHeight: 320, maxHeight: 560)
        }
    }
}

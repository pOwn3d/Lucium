import LuciumKit
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// What the person does with the page in front of them: share its address, save it as a PDF, open the downloads.
extension BrowserModel {
    /// The address that can be shared: a web page's, never the start page or a local file. Nothing while the screen of a failed load is up: the page
    /// under it is not the one the bar names, so it is not shared, saved, printed or searched.
    var shareURL: URL? {
        guard activeTab.map({ loadFailures[$0.id] == nil }) ?? true else { return nil }
        return PageShare.shareableURL(webView?.url?.absoluteString)
    }

    var pageTitle: String { webView?.title ?? "" }

    /// The address of the page as it is given away (copy, share, QR code): without its tracking parameters while the setting asks for it.
    var sharedURL: URL? { shareURL.map { URL(string: privacySettings.copiedAddress($0.absoluteString)) ?? $0 } }

    /// Puts a text on the pasteboard. What comes from a private tab stays on this device: the universal clipboard would carry it to the others.
    func copyToPasteboard(_ text: String) {
        UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: text]], options: activeTab?.isPrivate == true ? [.localOnly: true] : [:])
    }

    var canSavePDF: Bool { shareURL != nil }

    /// Searching in the page needs a page: the start page is drawn by SwiftUI, there is no text of the web to search.
    var canFindInPage: Bool { shareURL != nil && webView?.findInteraction != nil }

    /// Opens the system's find bar on the page in front of the person.
    func findInPage() {
        guard canFindInPage, let interaction = webView?.findInteraction else { return }
        presentFind(interaction)
    }

    /// The system's print sheet for the page in front of the person.
    func printPage() {
        guard let view = webView, canSavePDF else { return }
        let controller = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = pageTitle.isEmpty ? host : pageTitle
        controller.printInfo = info
        controller.printFormatter = view.viewPrintFormatter()
        controller.present(animated: true)
    }

    /// The page as a PDF in the folder of the downloads. The whole page is drawn, not only what is on screen (`WKPDFConfiguration` with no rectangle).
    func savePageAsPDF() async {
        guard let view = webView, canSavePDF else { return }
        let page = host
        let space = state.activeSpaceId
        do {
            let data = try await view.pdf(configuration: WKPDFConfiguration())
            downloads.save(pdf: data, title: view.title, host: page, spaceId: space)
        } catch {
            downloads.failPDF(host: page, error: error, spaceId: space)
        }
    }
}

/// The button of the page's actions, in the bottom bar: share, save as PDF, downloads. A menu of words; the project's own icon (`Icon.more`) is on the button.
struct PageActionsMenu: View {
    @Bindable var model: BrowserModel
    /// The bar of a phone held sideways has no room for the spaces and the gear: they are in this menu then.
    var holdsBarItems = false

    var body: some View {
        Menu {
            if holdsBarItems {
                // In the order of the board « iPhone paysage · menu ··· », read from the top: the spaces first. A picker, not buttons: the system
                // draws the check mark on the current space and VoiceOver says it is selected.
                Picker("spaces.title", selection: Binding(get: { model.activeSpace.id }, set: { model.selectSpace($0) })) {
                    ForEach(model.spaces) { space in Text(verbatim: "\(space.emoji) \(space.name)").tag(space.id) }
                }
                .pickerStyle(.inline)
                Button("spaces.title") { model.spacesSheetShown = true }
                Button("spaces.private.new") { model.newPrivateTab() }
                Divider()
                keptList
                laterButton
                bookmarkButton
                Divider()
                displayItems
                Divider()
                pageItems
                downloadsButton
                Button("settings.title") { model.openSettings() }
            } else {
                pageItems
                Divider()
                displayItems
                Divider()
                bookmarkButton
                laterButton
                keptList
                Divider()
                downloadsButton
            }
        } label: {
            IconView(.more).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        // The bar is at the bottom, where the system would turn the list upside down: the board is read from the top.
        .menuOrder(holdsBarItems ? .fixed : .automatic)
        .foregroundStyle(Color.primary)
        .accessibilityLabel(Text("page.more"))
    }

    @ViewBuilder private var pageItems: some View {
        if let url = model.sharedURL {
            ShareLink(item: url, subject: Text(verbatim: model.pageTitle)) { Text("page.share") }
        } else {
            Button("page.share") {}.disabled(true)
        }
        Button("page.find") { model.findInPage() }.disabled(!model.canFindInPage)
        Button("page.save-pdf") { Task { await model.savePageAsPDF() } }.disabled(!model.canSavePDF)
        Button("page.print") { model.printPage() }.disabled(!model.canSavePDF)
        if let site = model.siteOfActivePage {
            Button("sitedata.menu \(HostLines.unbroken(site))") { model.siteDataAsked = site }
        }
    }

    @ViewBuilder private var displayItems: some View {
        // The text size is changed step by step: these stay open so that a few taps reach the size wanted (the menu closes on the others).
        Button("page.zoom.in") { model.zoomPageIn() }
            .disabled(!model.canChangeDisplay || !model.activeDisplay.canZoomIn)
            .menuActionDismissBehavior(.disabled)
        Button("page.zoom.out") { model.zoomPageOut() }
            .disabled(!model.canChangeDisplay || !model.activeDisplay.canZoomOut)
            .menuActionDismissBehavior(.disabled)
        Button("page.zoom.reset \(model.activeDisplay.zoomPercent)") { model.resetPageZoom() }
            .disabled(!model.canChangeDisplay || !model.activeDisplay.isZoomed)
            .menuActionDismissBehavior(.disabled)
        if model.offersDesktopVersion {
            Toggle("page.desktop", isOn: Binding(get: { model.activeDisplay.desktop }, set: { model.setDesktopVersion($0) }))
                .disabled(!model.canChangeDisplay)
        }
    }

    private var bookmarkButton: some View {
        Button(model.activePageIsBookmarked ? "kept.menu.unbookmark" : "kept.menu.bookmark") { model.toggleBookmark() }
            .disabled(model.keepableTab == nil)
    }

    private var laterButton: some View { Button("kept.menu.later") { model.readLater() }.disabled(model.keepableTab == nil) }

    private var keptList: some View { Button("kept.menu.open") { model.showKept(model.keptList) } }

    private var downloadsButton: some View { Button("page.downloads") { model.downloads.sheetShown = true } }
}

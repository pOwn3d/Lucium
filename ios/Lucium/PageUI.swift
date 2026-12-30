import LuciumKit
import SwiftUI
import WebKit

/// A dialog a page asks for (`alert`, `confirm`, `prompt`). It belongs to its tab: it is drawn over that page only (`PagePanelView`), so it never
/// covers the bar, the other tabs stay usable, and the page waits for the answer.
struct PagePanel: Identifiable {
    enum Kind: Equatable {
        case alert, confirm
        case prompt(defaultText: String)
        /// A name and a password a server asks for; the answer is both, on two lines (`AuthChallengeRule.split`).
        case login(encrypted: Bool)
    }

    let id = UUID()
    let kind: Kind
    let host: String
    let message: String
    /// Called once. `nil`: dismissed. A string: accepted, with the text typed for a prompt.
    let answer: @MainActor (String?) -> Void
}

/// The web views' UI delegate. Without it WebKit drops a link that asks for a new window, and the dialogs of a page, with no word.
@MainActor
final class PageUI: NSObject, WKUIDelegate {
    weak var model: BrowserModel?

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        model?.openWindow(of: webView, configuration: configuration, address: navigationAction.request.url)
    }

    func webViewDidClose(_ webView: WKWebView) { model?.closeWindow(webView) }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        _ = await ask(.alert, message, in: webView, frame: frame)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await ask(.confirm, message, in: webView, frame: frame) != nil
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo) async -> String? {
        await ask(.prompt(defaultText: defaultText ?? ""), prompt, in: webView, frame: frame)
    }

    /// The long press on a link: the entries of Lucium above those WebKit proposes. A picture without a link keeps WebKit's menu as it is.
    func webView(_ webView: WKWebView, contextMenuConfigurationFor elementInfo: WKContextMenuElementInfo) async -> UIContextMenuConfiguration? {
        guard let model, let url = elementInfo.linkURL, let tab = model.tabId(of: webView) else { return nil }
        let actions = LinkMenuAction.offered(for: url, isPrivateTab: model.isPrivate(tab: tab))
        guard !actions.isEmpty else { return nil }
        return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak model, weak webView] suggested in
            let ours = actions.map { action in
                UIAction(title: Self.title(of: action)) { _ in
                    guard let model, let webView else { return }
                    model.perform(action, on: url, from: webView)
                }
            }
            return UIMenu(children: [UIMenu(options: .displayInline, children: ours)] + suggested)
        }
    }

    private static func title(of action: LinkMenuAction) -> String {
        switch action {
        case .newTab: String(localized: "linkmenu.new-tab")
        case .privateTab: String(localized: "linkmenu.private-tab")
        case .download: String(localized: "linkmenu.download")
        }
    }

    /// The camera and the microphone: the system asks the person, and only for the page on screen. The name is the one Swift gives
    /// `webView:requestMediaCapturePermissionForOrigin:…` (`WKUIDelegate.h`): under any other, the method is never called and every page asks.
    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo,
                 type: WKMediaCaptureType) async -> WKPermissionDecision {
        model?.capturePermission(for: webView) ?? .deny
    }

    private func ask(_ kind: PagePanel.Kind, _ message: String, in view: WKWebView, frame: WKFrameInfo) async -> String? {
        await withCheckedContinuation { continuation in
            guard let model else { return continuation.resume(returning: nil) }
            model.show(PagePanel(kind: kind, host: frame.securityOrigin.host, message: message) { continuation.resume(returning: $0) }, in: view)
        }
    }
}

extension BrowserModel {
    func isPrivate(tab id: String) -> Bool { state.tabs.first { $0.id == id }?.isPrivate == true }

    /// What an entry of the menu of a link does.
    func perform(_ action: LinkMenuAction, on url: URL, from view: WKWebView) {
        switch action {
        case .newTab:
            newTab()
            open(url.absoluteString)
        case .privateTab:
            newPrivateTab()
            open(url.absoluteString)
        case .download:
            let tab = tabId(of: view)
            let space = spaceId(of: view) ?? ""
            Task { @MainActor [weak self, weak view] in
                guard let self, let view else { return }
                let download = await view.startDownload(using: URLRequest(url: url))
                downloads.adopt(download, spaceId: space, isPrivate: tab.map(isPrivate(tab:)) ?? false)
            }
        }
    }

    /// The tab a web view belongs to.
    func tabId(of view: WKWebView) -> String? { webViews.first { $0.value === view }?.key }

    /// The page on screen asks for a new window (a link with `target`, `window.open`): a new tab, private when the one that asks is. The view is made
    /// with WebKit's own configuration, so that the new page can answer the one that opened it (sign-in windows do), and WebKit loads the address.
    func openWindow(of opener: WKWebView, configuration: WKWebViewConfiguration, address: URL?) -> WKWebView? {
        // The page under the screen of a failed load is alive but not the one the person looks at: it opens nothing.
        guard opener === webView, let parent = activeTab, loadFailures[parent.id] == nil else { return nil }
        // Another scheme (mail, telephone) is no page: it makes no tab.
        if let scheme = address?.scheme?.lowercased(), !["http", "https", "about", "blob", "data"].contains(scheme) { return nil }
        let id = UUID().uuidString.lowercased()
        leaveActiveTab()
        // Noted before the state changes: the screen shows the view of such a tab even while it has no address, never the start page.
        windowTabs.insert(id)
        if parent.isPrivate { state.openPrivateTab(id: id, in: parent.spaceId, now: clock()) } else { state.openTab(id: id, in: parent.spaceId, now: clock()) }
        state.record(tabId: id, url: address?.absoluteString, title: nil)
        guard let tab = activeTab, tab.id == id else { return nil }
        tabsSheetShown = false
        drawerEvent(.pageShown)
        // Its own scripts and rule lists: the configuration WebKit hands over holds the controller of the page that asks.
        configuration.userContentController = WKUserContentController()
        let view = makeView(for: tab, configuration: configuration)
        syncFrom(view)
        scheduleSave()
        Task { await sleepSurplus() }
        return view
    }

    /// `window.close()`, which WebKit accepts only from a window a script opened.
    func closeWindow(_ view: WKWebView) {
        guard let id = tabId(of: view), let tab = state.tabs.first(where: { $0.id == id }) else { return }
        close(tab)
    }

    func show(_ panel: PagePanel, in view: WKWebView) {
        // Under the screen of a failed load the page may still ask: it is answered no.
        guard let tab = tabId(of: view), loadFailures[tab] == nil else { return panel.answer(nil) }
        answerPanel(tab: tab, nil)  // one at a time for a tab
        pagePanels[tab] = panel
    }

    /// Answers the dialog of a tab, if it has one.
    func answerPanel(tab: String, _ value: String?) {
        pagePanels.removeValue(forKey: tab)?.answer(value)
    }

    /// A page that is not on screen gets neither the camera nor the microphone: a tab behind, or the page under the screen of a failed load.
    func capturePermission(for view: WKWebView) -> WKPermissionDecision {
        guard view === webView, let tab = tabId(of: view), loadFailures[tab] == nil else { return .deny }
        return .prompt
    }
}

/// The dialog of a page, over it: it scrolls, so a long message and the largest text stay whole.
struct PagePanelView: View {
    let panel: PagePanel
    let answer: (String?) -> Void
    @State private var text: String
    @State private var password = ""
    @Environment(\.dynamicTypeSize) private var typeSize

    init(panel: PagePanel, answer: @escaping (String?) -> Void) {
        self.panel = panel
        self.answer = answer
        if case .prompt(let defaultText) = panel.kind { _text = State(initialValue: defaultText) } else { _text = State(initialValue: "") }
    }

    private var asksText: Bool {
        if case .prompt = panel.kind { return true }
        return false
    }

    /// What « OK » answers.
    private var answered: String {
        if case .login = panel.kind { return "\(text)\n\(password)" }
        return text
    }

    var body: some View {
        ZStack {
            Color.sidebarVeil
            ScrollView {
                VStack(alignment: .leading, spacing: Gap.m) {
                    // The site that speaks is named, so that a page cannot pass its words for Lucium's.
                    Group {
                        if panel.host.isEmpty { Text("page.panel.title.page") } else { Text("page.panel.title \(HostLines.unbroken(panel.host))") }
                    }
                    .font(.headline)
                    .accessibilityAddTraits(.isHeader)
                    Text(verbatim: panel.message).frame(maxWidth: .infinity, alignment: .leading)
                    if asksText {
                        TextField("page.panel.field", text: $text, prompt: Text("page.panel.field").foregroundStyle(.secondaryText))
                            .textFieldStyle(.roundedBorder)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .onSubmit { answer(text) }
                    }
                    if case .login(let encrypted) = panel.kind {
                        if !encrypted { Text("page.login.insecure").foregroundStyle(Color.danger) }
                        TextField("page.login.name", text: $text, prompt: Text("page.login.name").foregroundStyle(.secondaryText))
                            .textContentType(.username)
                            .textFieldStyle(.roundedBorder)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("page.login.password", text: $password, prompt: Text("page.login.password").foregroundStyle(.secondaryText))
                            .textContentType(.password)
                            .textFieldStyle(.roundedBorder)
                            .onSubmit { answer(answered) }
                    }
                    buttons
                }
                .padding(Gap.l)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
                .frame(maxWidth: 420)
                .padding(Gap.l)
                .frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.center)
        }
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape) { answer(nil) }
    }

    private var buttons: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: Gap.s)) : AnyLayout(HStackLayout(spacing: Gap.s))
        return layout {
            if panel.kind != .alert {
                Button { answer(nil) } label: { Text("tabs.cancel").frame(maxWidth: .infinity, minHeight: 44) }
                    .buttonStyle(.bordered)
            }
            Button { answer(answered) } label: { Text("spaces.ok").frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.onAccent) }
                .buttonStyle(.borderedProminent)
                .tint(AccentFill())
        }
    }
}

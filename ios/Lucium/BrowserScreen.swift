import LuciumKit
import SwiftUI
import UIKit

/// The screen: the page, and under it the bottom bar of approach C (docs/ios.md, "Navigation"). While the application is locked it is a lock screen
/// and nothing else; while the space on screen is locked, the page is.
struct BrowserScreen: View {
    @Bindable var model: BrowserModel
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var cover = PrivacyCover()
    /// What the iPad's sidebar remembers while the window is turned or narrowed and the bottom bar takes over: whether it is shown, and which folders are open.
    @State private var expandedFolders: Set<String> = []
    @State private var barScroll = BarScroll()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        content
            // The appearance the person chose, or the one of the space on screen's theme; nil follows the system. A sheet or a cover does not inherit it: each one is given it below.
            .preferredColorScheme(model.forcedColorScheme)
            // The device lost its passcode, so the lock was turned off: the person is told, once, wherever they are.
            .adaptiveAlert(Text("lock.alert.title"), isPresented: switchedOffShown, close: "state.notice.ok", message: Text(LockNotice.switchedOffNoPasscode.text))
            .privacyPrompts(model)
            .task { await model.prepare() }
            .onChange(of: scenePhase, initial: true) { _, phase in model.sceneChanged(to: phase, cover: cover) }
            // iOS ends an application that holds too much: only the tab on screen keeps its view.
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.didReceiveMemoryWarningNotification)) { _ in
                Task { await model.sleepSurplus(underPressure: true) }
            }
            // The tabs and the command bar each take the whole screen, as on the mockups (`C2`, `Commandes`).
            .fullScreenCover(isPresented: $model.tabsSheetShown) {
                TabsSheet(model: model)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .fullScreenCover(isPresented: $model.commandBarShown, onDismiss: { model.commandBarSeed = "" }) {
                CommandBar(model: model, text: model.commandBarSeed, current: model.activeSpaceCovered ? "" : model.addressText)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .sheet(isPresented: $model.spacesSheetShown) {
                SpacesSheet(model: model)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            // A sheet on the phone; a window in two columns over the page where there is the room for the sidebar.
            .sheet(isPresented: Binding(get: { model.settingsShown && !model.usesSidebar }, set: { model.settingsShown = $0 })) {
                SettingsScreen(model: model)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .sheet(isPresented: Binding(get: { model.settingsShown && model.usesSidebar }, set: { model.settingsShown = $0 })) {
                SettingsSplitScreen(model: model)
                    .presentationSizing(.fitted)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .sheet(isPresented: $model.keptShown) {
                KeptPagesScreen(model: model)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .modifier(SiteDataFlow(model: model))
            .modifier(DownloadQuestionFlow(downloads: model.downloads))
            .sheet(isPresented: Binding(get: { model.downloads.sheetShown && !model.usesSidebar }, set: { model.downloads.sheetShown = $0 })) {
                DownloadsSheet(downloads: model.downloads)
                    .preferredColorScheme(model.forcedColorScheme)
            }
            .adaptiveAlert(Text("state.notice.title"), isPresented: $model.startupNoticeShown, close: "state.notice.ok", message: Text(notice))
            // Outside every sheet and cover, so that theirs follow it too.
            .toggleStyle(LargeTextToggleStyle())
            // The accent of the interface is the one of the space on screen, worked out from its hue as on the Mac (`SpaceAccent`). Last, outside every
            // sheet and cover: what they present would otherwise take the fixed `AccentColor` of the catalogue, a second accent.
            .spaceAccent(of: model.activeSpace)
    }

    private var switchedOffShown: Binding<Bool> {
        Binding(get: { model.lock?.notice == .switchedOffNoPasscode }, set: { shown in if !shown { model.lock?.dismissNotice() } })
    }

    @ViewBuilder private var content: some View {
        if let lock = model.lock, lock.appLocked {
            LockScreen(kind: .app, lock: lock, unlock: model.requestUnlock)
        } else {
            // The room the window has decides: the sidebar of the iPad in landscape, the bar at the bottom everywhere else (`NavigationLayout`).
            GeometryReader { geometry in
                let navigation = NavigationLayout.choose(width: geometry.size.width, height: geometry.size.height,
                                                         regularWidth: horizontalSizeClass == .regular, regularHeight: verticalSizeClass == .regular,
                                                         largeText: typeSize.isAccessibilitySize)
                // What the layout drawn and the orientation are, told to the model (the keyboard, the popovers and the settings read them).
                Color.clear
                    .accessibilityHidden(true)
                    .allowsHitTesting(false)
                    .onChange(of: navigation == .sidebar, initial: true) { _, sidebar in model.usesSidebar = sidebar }
                    .onChange(of: geometry.size.height > geometry.size.width, initial: true) { _, portrait in model.padPortrait = portrait }
                switch navigation {
                case .sidebar:
                    SidebarLayout(model: model, sidebarShown: $model.padSidebarShown, expandedFolders: $expandedFolders,
                                  overlays: geometry.size.height > geometry.size.width, width: geometry.size.width)
                case .bottomBar:
                    // On an iPhone the sidebar slides out from the left edge, above the page and the bar (decision of the project lead, 18 November 2026).
                    if EdgeDrawer.isAvailable(layout: .bottomBar, isPhone: model.isPhone) {
                        EdgeDrawerHost(model: model, expandedFolders: $expandedFolders, screenWidth: geometry.size.width) { pageAndBar }
                    } else {
                        pageAndBar
                    }
                }
            }
        }
    }

    private var pageAndBar: some View {
        // Only the single row of a phone held sideways slides away, never for VoiceOver, and never where there is no page to scroll.
        let hidden = verticalSizeClass == .compact && !UIAccessibility.isVoiceOverRunning && model.activeTab?.isBlank == false
            && model.activeTab.map { model.loadFailures[$0.id] == nil } == true && barScroll.collapse.hidden
        return VStack(spacing: 0) {
            SyncClosedBanner(model: model)
            KeepBanner(model: model)
            PageArea(model: model)
            if !hidden { BottomBar(model: model).transition(reduceMotion ? .opacity : .move(edge: .bottom)) }
        }
        // A touch at the bottom of the screen brings the bar back.
        .overlay(alignment: .bottom) {
            if hidden {
                Button { barScroll.reveal() } label: { Color.clear.frame(maxWidth: .infinity, maxHeight: 24).contentShape(Rectangle()) }
                    .accessibilityLabel(Text("bar.address.placeholder"))
            }
        }
        .animation(.easeOut(duration: 0.2), value: hidden)
        .onChange(of: model.webView, initial: true) { barScroll.follow(model.webView) }
        .onChange(of: model.host) { barScroll.reveal() }
    }

    /// What the person is told when the saved state could not be read (the file is kept aside, never deleted).
    private var notice: LocalizedStringKey {
        switch model.startup {
        case .setAside(.future, _, _): "state.notice.future"
        case .held: "state.notice.held"
        default: "state.notice.corrupt"
        }
    }
}

/// The page of the tab on screen: a lock screen while its space is locked, the start page for a blank tab, its web view, or a plain ground until the
/// blocker is ready.
struct PageArea: View {
    @Bindable var model: BrowserModel

    var body: some View {
        if let lock = model.lock, model.activeSpaceCovered {
            LockScreen(kind: .space(name: model.activeSpace.name), lock: lock, unlock: model.requestUnlock)
        } else if let tab = model.activeTab, tab.isBlank, !model.windowTabs.contains(tab.id) {
            // No page is loaded for it, so it does not wait for the blocker.
            StartView(model: model)
        } else if let view = model.webView {
            ZStack {
                WebViewHost(webView: view)
                // The load failed: the screen says why, over the web view (which keeps the page that was there, for a step back).
                if let tab = model.activeTab?.id, let failure = model.loadFailures[tab] {
                    LoadFailureView(failure: failure, retry: { model.navigationPolicy.retry(tab: tab) },
                                    openOverHttp: { model.navigationPolicy.openOverHttp(tab: tab) },
                                    editAddress: { model.commandBarSeed = failure.editableAddress ?? ""; model.commandBarShown = true },
                                    goBack: { model.navigationPolicy.goBack(tab: tab) },
                                    canGoBack: model.navigationPolicy.backStep(tab: tab) != nil,
                                    eraseSiteData: { model.siteDataAsked = SiteData.host(of: failure.address) },
                                    isPrivate: model.activeTab?.isPrivate == true,
                                    search: {
                                        let template = model.state.searchTemplate(forSpace: model.activeSpace.id)
                                        model.navigationPolicy.load(AddressResolver.searchAddress(for: failure.site, template: template), tab: tab)
                                    })
                }
                if let tab = model.activeTab?.id, let panel = model.pagePanels[tab] {
                    PagePanelView(panel: panel) { model.answerPanel(tab: tab, $0) }.id(panel.id)
                }
            }
        } else {
            // Until the blocker is ready no page is made, so that none loads unfiltered; the first launch compiles the lists, a few seconds.
            VStack(spacing: Gap.m) {
                ProgressView()
                Text("browser.preparing").font(.footnote).foregroundStyle(.secondaryText).multilineTextAlignment(.center)
            }
            .padding(Gap.xl)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color(.systemBackground))
            .accessibilityElement(children: .combine)
        }
    }
}

/// The question before a download: its name, where it comes from and its size.
private struct DownloadQuestionFlow: ViewModifier {
    let downloads: DownloadsModel

    func body(content: Content) -> some View {
        content.adaptiveAlert(Text("download.ask.title"), presenting: presented, close: "tabs.cancel",
                              choices: { _ in [DialogChoice(Text("download.ask.action")) { downloads.answer(true) }] },
                              message: { _ in message })
    }

    private var presented: Binding<DownloadQuestion?> {
        Binding(get: { downloads.question }, set: { value in
            guard value == nil, let asked = downloads.question else { return }
            // A dialog that goes away without a choice is a no. Answered on the next turn: the button that closed it runs its action first.
            Task { @MainActor in if downloads.question == asked { downloads.answer(false) } }
        })
    }

    private var message: Text {
        guard let question = downloads.question else { return Text(verbatim: "") }
        let size = question.bytes.map { $0.formatted(.byteCount(style: .file)) } ?? String(localized: "download.ask.unknown-size")
        return Text("download.ask.message \(question.name) \(HostLines.unbroken(question.host)) \(size)")
    }
}

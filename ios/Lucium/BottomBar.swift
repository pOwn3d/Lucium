import LuciumKit
import SwiftUI

/// Approach C of the mockups (`C1 · Navigation`): the address pill, and under it the spaces as round buttons, then back, forward and the tabs.
/// Every target is 44 pt, the minimum Apple asks for a finger. The pill is a button: it opens the command bar (`CommandBar`), where the address
/// is typed; the reload button sits inside it, as on the drawing. The gear of the settings (decision of 18 November 2026) is beside the pill, not in
/// the row below: that row already holds seven buttons, and an eighth would not fit a narrow phone or a fourth space. The iPhone's sidebar button is there too.
struct BottomBar: View {
    @Bindable var model: BrowserModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.verticalSizeClass) private var verticalSizeClass

    private var singleRow: Bool { TabsSheetLayout.choose(compactHeight: verticalSizeClass == .compact, largeText: false).singleRowBar }

    var body: some View {
        VStack(spacing: Gap.xs) {
            DownloadStrip(downloads: model.downloads)
            if singleRow {
                // A phone held sideways: one row, the spaces and the settings in the « ··· » menu (audit of 24 December 2026, choice 1).
                HStack(spacing: Gap.hair) {
                    sidebarButton
                    addressPill
                    backAndForward
                    PageActionsMenu(model: model, holdsBarItems: true)
                    tabsButton.overlay { tabCount }
                }
            } else {
                HStack(spacing: 6) {
                    sidebarButton
                    addressPill
                    barButton(.settings, label: "settings.title", enabled: true) { model.openSettings() }
                }
                HStack(spacing: Gap.hair) {
                    ForEach(model.spaces) { space in spaceButton(space) }
                    Spacer(minLength: 0)
                    backAndForward
                    PageActionsMenu(model: model)
                    tabsButton
                }
            }
        }
        .padding(.horizontal, 10)
        // The single row and the home indicator under it take 68 pt (board « iPhone paysage »).
        .padding(.top, singleRow ? Gap.hair : Gap.s)
        .padding(.bottom, singleRow ? Gap.hair : Gap.xs)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
        // Pull the bar up: the tabs come out (card 679). Simultaneous, so that a tap on a button still works; `BarPull` decides which drags count.
        .simultaneousGesture(
            DragGesture(minimumDistance: 12).onEnded { drag in
                if BarPull.opensTabs(dx: drag.translation.width, dy: drag.translation.height, velocityY: drag.velocity.height) {
                    model.tabsSheetShown = true
                }
            }
        )
    }

    /// The sidebar button (card 664): the iPhone's only (the iPad has its own toggle). The sidebar that is out covers it, so it is not drawn then and only
    /// its room is kept: the `accessibilityHidden` of the page behind does not take it out of the accessibility tree.
    @ViewBuilder private var sidebarButton: some View {
        if EdgeDrawer.isAvailable(layout: .bottomBar, isPhone: model.isPhone) {
            if model.drawerShown {
                Color.clear.frame(width: 44, height: 44).accessibilityHidden(true)
            } else {
                barButton(.sidebar, label: "sidebar.show", enabled: true) {
                    withAnimation(reduceMotion ? nil : .snappy(duration: 0.3)) { model.toggleDrawer() }
                }
                .accessibilityIdentifier("bar-sidebar")
            }
        }
    }

    @ViewBuilder private var backAndForward: some View {
        barButton(.back, label: "bar.back", enabled: model.canGoBack, action: model.goBack)
        barButton(.forward, label: "bar.forward", enabled: model.canGoForward, action: model.goForward)
    }

    private var tabsButton: some View {
        barButton(.tabs, label: "bar.tabs.of \(model.activeSpace.name)", enabled: true) { model.tabsSheetShown = true }
    }

    private var tabCount: some View {
        Text(verbatim: "\(model.todayTabs.count)").font(.caption2.weight(.semibold)).dynamicTypeSize(...DynamicTypeSize.large)
            .offset(x: -2, y: 2).allowsHitTesting(false)
    }

    private var addressPill: some View {
        HStack(spacing: 0) {
            Button { model.commandBarShown = true } label: {
                HStack(spacing: 0) {
                    AddressLabel(model: model)
                    Spacer(minLength: 0)
                }
                .font(.subheadline)
                .lineLimit(1)
                .padding(.leading, 14)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("bar.address.placeholder"))
            .accessibilityValue(AddressLabel.spoken(model))
            Button { model.reloadOrStop() } label: {
                IconView(model.isLoading ? .close : .reload, size: 18).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(.fieldHint)
            .accessibilityLabel(Text(model.isLoading ? "bar.stop" : "bar.reload"))
        }
        // 44 points at least, and as tall as its line at the largest sizes.
        .frame(minHeight: 44)
        .fixedSize(horizontal: false, vertical: true)
        .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
        .contextMenu {
            CopyAddressButton(model: model)
            if let site = model.siteOfActivePage {
                Button("sitedata.menu \(HostLines.unbroken(site))") { model.siteDataAsked = site }
            }
        }
    }

    private func spaceButton(_ space: Space) -> some View {
        let selected = space.id == model.activeSpace.id
        return Button { model.selectSpace(space.id) } label: {
            SpacePastille(space: space, colors: model.colors(of: space), size: 30, selected: selected)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button("spaces.title") { model.spacesSheetShown = true }
            Button("spaces.private.new") { model.newPrivateTab() }
        }
        .accessibilityLabel(Text("bar.space.of \(space.name)"))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func barButton(_ icon: Icon, label: LocalizedStringKey, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) { IconView(icon).frame(width: 44, height: 44).contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .foregroundStyle(enabled ? Color.primary : Color.disabledInk)
            .disabled(!enabled)
            .accessibilityLabel(Text(label))
    }
}

/// What the address pill says while idle: the icon of the page (a mask for a private tab), « Not secure » for a page that did not come over an encrypted
/// connection, and the host only (what the Mac's address place shows), cut by its start so that the name that says whose site it is stays; the whole
/// address is in the command bar. The bottom bar and the iPad's page toolbar both draw it.
struct AddressLabel: View {
    let model: BrowserModel
    @Environment(\.dynamicTypeSize) private var typeSize

    /// What VoiceOver reads for the pill: the whole host, and that the page is not secure.
    static func spoken(_ model: BrowserModel) -> Text {
        Text(verbatim: model.isInsecure ? "\(model.host), \(String(localized: "bar.insecure"))" : model.host)
    }

    var body: some View {
        // The words only when the whole host fits beside them: they would otherwise take the room of the name of the site, on a narrow iPhone or at
        // a large size of text. The warning sign stays either way, and VoiceOver says them; at the largest sizes they never show.
        if model.isInsecure, !typeSize.isAccessibilitySize {
            ViewThatFits(in: .horizontal) {
                row(words: true)
                row(words: false)
            }
        } else {
            row(words: false)
        }
    }

    private func row(words: Bool) -> some View {
        HStack(spacing: 6) {
            if model.activeTab?.isPrivate == true {
                ProjectIcon(name: .privateMask, size: 16).foregroundStyle(.fieldHint)  // what a private tab is, always in sight
            } else if !model.isInsecure {
                IconView(.link, size: 15).foregroundStyle(.fieldHint)
            }
            if model.isInsecure {
                IconView(.alert, size: 15).foregroundStyle(Color.danger)
                if words { Text("bar.insecure").foregroundStyle(Color.danger).fixedSize() }
            }
            if model.host.isEmpty, UserDefaults.standard.string(forKey: "diag") == "hint" {
                Color.clear.frame(width: 10, height: 10)
            } else if model.host.isEmpty {
                // The whole hint when the pill has the room for it, one word otherwise: never cut in the middle. VoiceOver reads the whole one
                // (the label of the button).
                ViewThatFits(in: .horizontal) {
                    Text("bar.address.placeholder").fixedSize()
                    Text("bar.address.short").minimumScaleFactor(0.5)
                }
                .foregroundStyle(.fieldHint)
            } else {
                // At the largest sizes the name shrinks to stay whole before it is cut.
                Text(verbatim: model.host).truncationMode(.head).minimumScaleFactor(typeSize.isAccessibilitySize ? 0.5 : 1)
            }
        }
    }
}

/// « Copy address » in the long-press menu of the pill, nothing on a tab with no page or in a locked space.
struct CopyAddressButton: View {
    let model: BrowserModel

    var body: some View {
        if !model.activeSpaceCovered, !model.addressText.isEmpty {
            Button("share.copy-address") { model.copyToPasteboard(model.privacySettings.copiedAddress(model.addressText)) }
        }
    }
}

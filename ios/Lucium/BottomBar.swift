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
                // A phone held sideways: one row, the spaces in a menu (board IL01).
                HStack(spacing: Gap.hair) {
                    sidebarButton
                    spacesMenu
                    backAndForward
                    addressPill
                    barButton(.settings, label: "settings.title", enabled: true) { model.openSettings() }
                    PageActionsMenu(model: model)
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
        // 56 pt for the single row (board IL01).
        .padding(.top, singleRow ? 6 : Gap.s)
        .padding(.bottom, singleRow ? 6 : Gap.xs)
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

    /// The sidebar button (card 664): the iPhone's only (the iPad has its own toggle).
    @ViewBuilder private var sidebarButton: some View {
        if EdgeDrawer.isAvailable(layout: .bottomBar, isPhone: model.isPhone) {
            barButton(.sidebar, label: model.drawerShown ? "sidebar.hide" : "sidebar.show", enabled: true) {
                withAnimation(reduceMotion ? nil : .snappy(duration: 0.3)) { model.toggleDrawer() }
            }
            .accessibilityIdentifier("bar-sidebar")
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

    private var spacesMenu: some View {
        Menu {
            // A picker, not buttons: the system draws the check mark on the current space and VoiceOver says it is selected.
            Picker("spaces.title", selection: Binding(get: { model.activeSpace.id }, set: { model.selectSpace($0) })) {
                ForEach(model.spaces) { space in Text(verbatim: "\(space.emoji) \(space.name)").tag(space.id) }
            }
            .pickerStyle(.inline)
            .labelsHidden()
            Divider()
            Button("spaces.title") { model.spacesSheetShown = true }
            Button("spaces.private.new") { model.newPrivateTab() }
        } label: {
            SpacePastille(space: model.activeSpace, colors: model.colors(of: model.activeSpace), size: 30)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .accessibilityLabel(Text("bar.space.of \(model.activeSpace.name)"))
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
            .accessibilityValue(Text(verbatim: model.host))
            Button { model.reloadOrStop() } label: {
                IconView(model.isLoading ? .close : .reload, size: 18).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(.fieldHint)
            .accessibilityLabel(Text(model.isLoading ? "bar.stop" : "bar.reload"))
        }
        .frame(height: 44)
        .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
        .contextMenu {
            if let site = model.siteOfActivePage {
                Button("sitedata.menu \(site)") { model.siteDataAsked = site }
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
            .foregroundStyle(enabled ? Color.primary : Color.secondary.opacity(0.5))
            .disabled(!enabled)
            .accessibilityLabel(Text(label))
    }
}

/// What the address pill says while idle: the icon of the page (a mask for a private tab) and the host only (what the Mac's address place shows); the
/// whole address is typed in the command bar. The bottom bar and the iPad's page toolbar both draw it.
struct AddressLabel: View {
    let model: BrowserModel

    var body: some View {
        HStack(spacing: 6) {
            if model.activeTab?.isPrivate == true {
                ProjectIcon(name: .privateMask, size: 16).foregroundStyle(.fieldHint)  // what a private tab is, always in sight
            } else {
                IconView(.link, size: 15).foregroundStyle(.fieldHint)
            }
            if model.host.isEmpty {
                Text("bar.address.placeholder").foregroundStyle(.fieldHint)
            } else {
                Text(verbatim: model.host)
            }
        }
    }
}

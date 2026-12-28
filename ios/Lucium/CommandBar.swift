import LuciumKit
import SwiftUI

/// The command bar (mockup `Commandes`): a full screen opened by the address pill. What is typed finds the open tabs (of every space, each with
/// its space), the commands, the favourites of the profile, and ends with what Enter does: open the address, or search with the engine of the
/// profile. The sources are the ones the Mac's bar has that the iPhone has too (docs/ios.md, §4.1), and the history of this phone (§ "Historique").
struct CommandBar: View {
    @Bindable var model: BrowserModel
    @State private var text: String
    @State private var filter: Filter?
    @State private var selection: TextSelection?
    /// The address of the page on screen when the bar opened with it, else empty.
    private let current: String
    @FocusState private var focused: Bool
    @Environment(\.locale) private var locale
    @ScaledMetric(relativeTo: .body) private var bodyLine = 22.0
    @Environment(\.dynamicTypeSize) private var typeSize

    enum Filter { case commands, tabs, history }

    /// `text` and `filter` are what the bar opens with (« Change the address », or a test that looks at a screen). With no `text`, the field holds the
    /// `current` address, selected: read it, copy it, correct it, or type over it.
    init(model: BrowserModel, text: String = "", current: String = "", filter: Filter? = nil) {
        self.model = model
        self.current = text.isEmpty ? current : ""
        _text = State(initialValue: text.isEmpty ? current : text)
        _filter = State(initialValue: filter)
    }

    var body: some View {
        VStack(spacing: 0) {
            // The band of the status bar takes the colour of the space, as on the drawing.
            Color.clear.frame(height: 0).background { SpaceGradient(colors: model.colors(of: model.activeSpace)).ignoresSafeArea(edges: .top) }
            field
            chips
            // The history alone is a `List`, the only container that gives its rows a swipe.
            if filter == .history {
                historyList
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 0) { results }
                        .padding(.horizontal, Gap.s)
                        .padding(.bottom, Gap.xl)
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .background(Color(.systemBackground))
        .onAppear { focused = true }
    }

    // MARK: Field and filters

    private var field: some View {
        // At the accessibility sizes « Cancel » takes its own line, above a field that has the whole width.
        let large = typeSize.isAccessibilitySize
        let layout = large ? AnyLayout(VStackLayout(alignment: .trailing, spacing: Gap.xs)) : AnyLayout(HStackLayout(spacing: 10))
        return layout {
            if large { cancelButton }
            HStack(spacing: Gap.s) {
                IconView(.search, size: 18).foregroundStyle(.fieldHint)
                TextField(large ? "" : "bar.address.placeholder", text: $text, selection: $selection, prompt: large ? nil : Text("bar.address.placeholder").foregroundStyle(.fieldHint))
                    // The system shrinks a placeholder that does not fit: at those sizes it is drawn here, at full size, on two lines.
                    .overlay(alignment: .leading) {
                        if large && text.isEmpty {
                            Text("bar.address.placeholder").foregroundStyle(.fieldHint).lineLimit(2).allowsHitTesting(false).accessibilityHidden(true)
                        }
                    }
                    .font(.body)
                    .focused($focused)
                    .onChange(of: focused) {
                        if focused, !current.isEmpty, text == current { selection = TextSelection(range: text.startIndex..<text.endIndex) }
                    }
                    .keyboardType(.webSearch)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .onSubmit { model.open(text) }
                    .accessibilityLabel(Text("bar.address.placeholder"))
            }
            .padding(.horizontal, Gap.m)
            .frame(minHeight: large ? 96 : 48)
            .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: Radius.l, style: .continuous).strokeBorder(.accentText, lineWidth: Stroke.ring) }
            if !large { cancelButton }
        }
        .padding(.leading, Gap.l)
        .padding(.trailing, Gap.m)
        .padding(.top, Gap.xs)
    }

    private var cancelButton: some View {
        Button("command.cancel") { model.commandBarShown = false }
            .frame(minHeight: 44)
    }

    private var chips: some View {
        // The chips keep their whole words and scroll sideways when the row is too narrow.
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Gap.s) {
                chip(.commands, icon: .commands, title: "command.filter.commands")
                chip(.tabs, icon: .tabs, title: "command.filter.tabs")
                // The chip leads somewhere only while the profile keeps pages (or has some): otherwise it is not drawn.
                if model.historyAvailable || filter == .history { chip(.history, icon: .history, title: "command.filter.history") }
            }
            .fixedSize()
        }
        .padding(.horizontal, Gap.l)
        .padding(.top, Gap.m)
        .padding(.bottom, Gap.xs)
    }

    private func chip(_ value: Filter, icon: Icon, title: LocalizedStringKey) -> some View {
        let on = filter == value
        return Button { filter = on ? nil : value } label: {
            HStack(spacing: 6) {
                IconView(icon, size: 15)
                Text(title).font(.footnote)
            }
            .foregroundStyle(on ? AnyShapeStyle(.accentText) : AnyShapeStyle(Color.secondaryText))
            .padding(.horizontal, Gap.m)
            .frame(minHeight: 36)
            .background(on ? AnyShapeStyle(.accentFill.opacity(0.14)) : AnyShapeStyle(Color(.systemBackground)), in: Capsule())
            .overlay { Capsule().strokeBorder(on ? AnyShapeStyle(.accentFill) : AnyShapeStyle(Color.primary.opacity(0.1)), lineWidth: Stroke.hairline) }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Results

    /// What the lists say for the text typed, read through the model (which knows what the lock hides) and put in order by `CommandBarLayout`.
    // The address the bar opened with is not a search until it is changed: the tabs and favourites stay listed.
    private var content: CommandBarContent { model.commandBarContent(for: text == current ? "" : text, filter: filter) }

    @ViewBuilder private var results: some View {
        let content = content
        ForEach(content.sections) { section in
            switch section {
            case .enter(let resolved): enterRow(resolved, query: content.query)
            case .tabs:
                header("command.section.tabs")
                ForEach(content.tabs) { tab in tabRow(tab) }
            case .commands:
                header("command.section.commands")
                ForEach(content.commands) { item in commandRow(item) }
            case .favorites:
                header("command.section.favorites")
                ForEach(content.favorites) { favorite in favoriteRow(favorite) }
            case .history:
                header("command.section.history")
                ForEach(content.history) { entry in historyRow(entry) }
            }
        }
    }

    private var historyList: some View {
        List {
            if content.history.isEmpty { emptyHistory }
            ForEach(HistoryDay.group(content.history, calendar: .current, now: model.clock())) { day in
                Section {
                    ForEach(day.entries) { entry in
                        historyRow(entry)
                            // One button, and a full swipe deletes at once (board HI01).
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button("history.delete", role: .destructive) { model.forgetHistoryEntry(entry) }.tint(Color.deleting)
                            }
                            .listRowInsets(EdgeInsets(top: 0, leading: Gap.s, bottom: 0, trailing: Gap.s))
                            .listRowSeparator(.hidden)
                    }
                } header: {
                    header(dayTitle(day), ink: .detailText).listRowInsets(EdgeInsets(top: 0, leading: Gap.s, bottom: 0, trailing: Gap.s))
                }
            }
        }
        .listStyle(.plain)
        .scrollDismissesKeyboard(.interactively)
    }

    /// An empty history says so, and leads to the setting that keeps it (audit of 24 December 2026, choice 7).
    @ViewBuilder private var emptyHistory: some View {
        let nothingTyped = text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        Text(nothingTyped ? "command.history.empty" : "kept.none").font(.subheadline).foregroundStyle(.secondaryText).listRowSeparator(.hidden)
        if nothingTyped {
            Button("command.history.settings") {
                model.commandBarShown = false
                model.openSettings(on: .history)
            }
            .frame(minHeight: 44)
            .foregroundStyle(.accentText)
            .listRowSeparator(.hidden)
        }
    }

    private func dayTitle(_ day: HistoryDay) -> Text { HistoryScreen.dayTitle(day, locale: locale) }

    /// The line the Go key runs, first in the list and drawn as the one that is chosen (the tint of a chosen row), as the Mac's bar does.
    @ViewBuilder private func enterRow(_ resolved: ResolvedInput, query: String) -> some View {
        switch resolved {
        case .url(let address):
            header("command.section.open")
            let host = AddressResolver.host(of: address)
            row(icon: AnyView(plainTile(.link)), title: Text(verbatim: address), detail: Text(verbatim: address), selected: false, chosen: true,
                titleView: host.isEmpty ? nil : AnyView(HostText(host: host))) { model.open(query) }
        case .search:
            header("command.section.search")
            row(icon: AnyView(plainTile(.search)), title: Text(verbatim: "«\u{202f}\(query)\u{202f}»"), detail: Text(verbatim: model.searchEngineName), selected: false, chosen: true) { model.open(query) }
        }
    }

    private func header(_ key: LocalizedStringKey) -> some View { header(Text(key)) }

    private func header(_ title: Text, ink: Color? = nil) -> some View {
        title
            .font(.caption.weight(.semibold))
            .tracking(0.6)
            .textCase(.uppercase)
            .foregroundStyle(ink.map { AnyShapeStyle($0) } ?? AnyShapeStyle(Color.secondaryText))
            .padding(.horizontal, Gap.m)
            .padding(.top, Gap.m)
            .padding(.bottom, Gap.xs)
            .accessibilityAddTraits(.isHeader)
    }

    private func tabRow(_ tab: TabItem) -> some View {
        let space = model.spaces.first { $0.id == tab.spaceId }
        let shown = model.isShown(tab) && tab.spaceId == model.activeSpace.id
        return row(icon: AnyView(SiteTile(address: tab.url, size: 28)),
                   title: Text(verbatim: tab.title),
                   detail: nil, selected: shown,
                   trailing: space.map { AnyView(spaceChip($0)) }, titleView: tab.title.isEmpty ? AnyView(HostText(host: AddressResolver.host(of: tab.url))) : nil,
                   detailView: hostDetail(tab.url, chosen: shown)) { model.show(tab) }
    }

    private func favoriteRow(_ favorite: Favorite) -> some View {
        row(icon: AnyView(SiteTile(address: favorite.url, size: 28)), title: Text(verbatim: favorite.title),
            detail: nil, selected: model.isShown(favorite),
            trailing: AnyView(IconView(.chevron, size: 18).foregroundStyle(.accentText)), detailView: hostDetail(favorite.url, chosen: model.isShown(favorite))) { model.openFavorite(favorite) }
    }

    /// A page of the history. A long press (or the VoiceOver action) forgets it; the row opens it in the tab on screen, as the Go key does.
    private func historyRow(_ entry: HistoryEntry) -> some View {
        let name = entry.title.isEmpty ? AddressResolver.host(of: entry.url) : entry.title
        let host = AddressResolver.host(of: entry.url)
        return row(icon: AnyView(SiteTile(address: entry.url, size: 28)), title: Text(verbatim: name),
                   detail: nil, selected: false, titleView: entry.title.isEmpty ? AnyView(HostText(host: host)) : nil,
                   detailView: AnyView(HostText(host: host).font(.footnote).foregroundStyle(Color.detailText))) { model.open(entry.url) }
            .contextMenu { Button("command.history.forget", role: .destructive) { model.forgetHistoryEntry(entry) } }
            .accessibilityAction(named: Text("command.history.forget")) { model.forgetHistoryEntry(entry) }
    }

    private func hostDetail(_ url: String, chosen: Bool) -> AnyView {
        AnyView(HostText(host: AddressResolver.host(of: url)).font(.footnote).foregroundStyle(Color.rowDetail(chosen: chosen)))
    }

    private func commandRow(_ item: CommandItem) -> some View {
        row(icon: AnyView(plainTile(item.icon)), title: Text(verbatim: item.title), detail: nil, selected: false) {
            model.commandBarShown = false
            item.run(model)
        }
    }

    private func plainTile(_ icon: Icon) -> some View {
        IconView(icon, size: 16).foregroundStyle(.fieldHint).frame(width: 28, height: 28)
            .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.s, style: .continuous))
    }

    /// The space a tab is in: its pastille (the emoji on the colours of its theme), the name beside.
    private func spaceChip(_ space: Space) -> some View { SpaceChip(space: space, colors: model.colors(of: space)) }

    private func row(icon: AnyView, title: Text, detail: Text?, selected: Bool, chosen: Bool = false, trailing: AnyView? = nil,
                     titleView: AnyView? = nil, detailView: AnyView? = nil, action: @escaping () -> Void) -> some View {
        // At the largest sizes of text a row gives its words the whole width: the chip of the space goes under them, and a title may take lines.
        let large = typeSize.isAccessibilitySize
        return Button(action: action) {
            HStack(alignment: large ? .top : .center, spacing: Gap.m) {
                if large { icon.onFirstLine(bodyLine) } else { icon }
                VStack(alignment: .leading, spacing: Gap.hair) {
                    if let titleView { titleView.font(.body) } else { title.font(.body).lineLimit(large ? 4 : 1) }
                    if let detailView { detailView }
                    if let detail { detail.font(.footnote).foregroundStyle(Color.rowDetail(chosen: selected || chosen)).lineLimit(large ? 3 : 1) }
                    if large, let trailing { trailing.padding(.top, Gap.xs) }
                }
                Spacer(minLength: 8)
                if !large { trailing }
            }
            .padding(.horizontal, Gap.m)
            .frame(minHeight: 56)
            .background(selected || chosen ? AnyShapeStyle(.accentFill.opacity(0.14)) : AnyShapeStyle(Color.clear), in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// A command of the bar: a title in the language of the interface, an icon, and what it does. Which ones are offered depends on the page on screen.
struct CommandItem: Identifiable {
    let id: String
    let title: String
    let icon: Icon
    let run: @MainActor (BrowserModel) -> Void

    @MainActor static func available(in model: BrowserModel) -> [CommandItem] {
        // A locked space has nothing to do from here, not even a new tab (the sheet of tabs does the same).
        if model.activeSpaceCovered { return [] }
        var items = [CommandItem(id: "new-tab", title: String(localized: "command.new-tab"), icon: .plus) { $0.newTab() }]
        if let tab = model.activeTab, !tab.isBlank {
            items.append(CommandItem(id: "reload", title: String(localized: "command.reload"), icon: .reload) { $0.reloadOrStop() })
            items.append(tab.pinned
                ? CommandItem(id: "unpin", title: String(localized: "command.unpin"), icon: .pin) { $0.unpin(tab) }
                : CommandItem(id: "pin", title: String(localized: "command.pin"), icon: .pin) { $0.pin(tab) })
            if !tab.isPrivate, !model.isFavorite(tab) { items.append(CommandItem(id: "favorite", title: String(localized: "command.add-favorite"), icon: .star) { $0.addFavorite(tab) }) }
            items.append(CommandItem(id: "archive", title: String(localized: "command.archive"), icon: .archive) { $0.archive(tab) })
        }
        if let tab = model.activeTab { items.append(CommandItem(id: "close", title: String(localized: "command.close-tab"), icon: .close) { $0.close(tab) }) }
        if model.todayTabs.contains(where: { !model.isShown($0) }) {
            items.append(CommandItem(id: "archive-all", title: String(localized: "tabs.archive-all"), icon: .archive) { $0.archiveToday() })
        }
        return items
    }
}

/// What the command bar lists for a text typed: the tabs, commands and favourites that answer, the line the Go key runs, and the order of it all.
struct CommandBarContent {
    var query: String
    var tabs: [TabItem]
    var commands: [CommandItem]
    var favorites: [Favorite]
    var history: [HistoryEntry] = []
    var enter: ResolvedInput?

    var sections: [CommandBarSection] {
        CommandBarLayout.sections(enter: enter, hasTabs: !tabs.isEmpty, hasCommands: !commands.isEmpty, hasFavorites: !favorites.isEmpty, hasHistory: !history.isEmpty)
    }
}

extension BrowserModel {
    /// The lists of the command bar for `text`, under a `filter` or not. Every list goes through the model, which knows what the lock hides: the tabs of
    /// a locked space are never offered, nor its favourites.
    func commandBarContent(for text: String, filter: CommandBar.Filter?) -> CommandBarContent {
        let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let tabs = filter == .commands || filter == .history ? [] : commandTabs(matching: text)
        let favorites = filter == nil ? commandFavorites(matching: text) : []
        // Among the other answers the history shows a few lines for what is typed (the Mac lists four); under its own chip it lists the recent pages.
        let history: [HistoryEntry]
        switch filter {
        case .history?: history = historyEntries(matching: text, limit: 50)
        case nil: history = query.isEmpty ? [] : historyEntries(matching: text, limit: 4)
        default: history = []
        }
        var commands: [CommandItem] = []
        if filter != .tabs, filter != .history {
            let all = CommandItem.available(in: self)
            if filter == .commands {
                commands = query.isEmpty ? all : all.filter { Match.score($0.title, query: query) > 0 }
            } else if !query.isEmpty {
                // Among the other answers, a command shows only when what is typed names it (a word start or more).
                commands = all.filter { Match.score($0.title, query: query) >= 50 }
            }
        }
        let enter = filter == nil && !query.isEmpty ? AddressResolver.resolve(query, searchTemplate: state.searchTemplate(forSpace: activeSpace.id)) : nil
        return CommandBarContent(query: query, tabs: tabs, commands: commands, favorites: favorites, history: history, enter: enter)
    }
}

import LuciumKit
import SwiftUI

/// The tabs of the active space (mockup `C2 · Onglets de l'espace`): the spaces and the profile on top, a search of the tabs, the favourites as
/// tiles, the pinned tabs and folders, Today (with "Archive all"), and under it the archive. A full screen, closed by "Done".
struct TabsSheet: View {
    @Bindable var model: BrowserModel
    @State private var path: [SheetRoute] = []
    @State private var query = ""
    @State private var namingFolder = false
    @State private var nameText = ""
    @FocusState private var searching: Bool
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @Environment(\.dynamicTypeSize) private var typeSize

    private var layout: TabsSheetLayout { TabsSheetLayout.choose(compactHeight: verticalSizeClass == .compact, largeText: typeSize.isAccessibilitySize) }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                if layout.topBar {
                    topBar.background { headerGround }
                } else {
                    header.background { headerGround }
                    searchField
                }
                content
            }
            .background(Color(.systemGroupedBackground))
            // The two buttons leave while the search is typed: they and the keyboard hid every result.
            .safeAreaInset(edge: .bottom, spacing: 0) { if !layout.topBar && !searching { footer } }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: SheetRoute.self) { route in
                switch route {
                case .folder(let id): FolderPage(model: model, folderId: id, path: $path)
                case .archive: ArchiveScreen(model: model)
                case .history:
                    HistoryScreen(model: model) { model.tabsSheetShown = false }
                        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("tabs.done") { model.tabsSheetShown = false } } }
                }
            }
        }
        .namePrompt("folder.new.title", isPresented: $namingFolder, text: $nameText, placeholder: "folder.name", confirm: "folder.save") {
            model.newFolder(named: nameText)
        }
    }

    // MARK: Header

    private var header: some View {
        VStack(alignment: .leading, spacing: Gap.s) {
            // The names stay whole and the row scrolls sideways, at every size of text (board AX01).
            ScrollViewReader { scroll in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Gap.xs) {
                        ForEach(model.spaces) { space in spacePill(space).id(space.id) }
                        Button {
                            // The spaces sheet takes this one's place, as it did before this screen was drawn.
                            model.tabsSheetShown = false
                            model.spacesSheetShown = true
                        } label: { IconView(.more).frame(width: 44, height: 44).contentShape(Rectangle()) }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text("spaces.title"))
                    }
                    .padding(.trailing, Gap.xl)
                }
                // The edge fades, so that a name that goes past it reads as "more to scroll"; the space in use is brought whole into sight.
                .mask {
                    HStack(spacing: 0) {
                        Color.maskOpaque
                        LinearGradient(colors: [.maskOpaque, .clear], startPoint: .leading, endPoint: .trailing).frame(width: Gap.xl)
                    }
                }
                .onAppear { scroll.scrollTo(model.activeSpace.id) }
                .onChange(of: model.activeSpace.id) { scroll.scrollTo(model.activeSpace.id) }
            }
            if layout.showsProfile {
                HStack(spacing: 6) {
                    IconView(.person, size: 14)
                    Text("tabs.profile \(model.profileTitle)")
                }
                .font(.footnote)
                .foregroundStyle(.tintedSecondaryText)
                .padding(.horizontal, 6)
            }
        }
        .padding(.horizontal, Gap.m)
        .padding(.top, Gap.xs)
        .padding(.bottom, Gap.m)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// The one bar of a phone held sideways (board IL02): the space in a menu, the search, « + » and « Done ».
    private var topBar: some View {
        VStack(spacing: Gap.xs) {
            HStack(spacing: Gap.s) {
                spaceMenu
                if layout.searchInTopBar { searchBox } else { Spacer(minLength: 0) }
                if !model.activeSpaceCovered {
                    Button { model.newTab() } label: { IconView(.plus).frame(width: 44, height: 44).contentShape(Rectangle()) }
                        .buttonStyle(.plain)
                        .foregroundStyle(.accentText)
                        .accessibilityLabel(Text("tabs.new"))
                }
                Button { model.tabsSheetShown = false } label: { Text("tabs.done").fontWeight(.semibold).wholeWord().frame(minHeight: 44).contentShape(Rectangle()) }
                    .buttonStyle(.plain)
            }
            if !layout.searchInTopBar { searchBox }
        }
        .padding(.horizontal, Gap.l)
        .padding(.vertical, Gap.xs)
    }

    /// The spaces, the profile of the one on screen, and the way to manage them.
    private var spaceMenu: some View {
        Menu {
            Section {
                Picker("spaces.title", selection: Binding(get: { model.activeSpace.id }, set: { model.selectSpace($0) })) {
                    ForEach(model.spaces) { space in Text(verbatim: "\(space.emoji) \(space.name)").tag(space.id) }
                }
                .pickerStyle(.inline)
            } header: {
                Text("tabs.profile \(model.profileTitle)")
            }
            Button("spaces.title") {
                model.tabsSheetShown = false
                model.spacesSheetShown = true
            }
        } label: {
            HStack(spacing: 6) {
                SpacePastille(space: model.activeSpace, colors: model.colors(of: model.activeSpace), size: 22)
                Text(verbatim: model.activeSpace.name).font(.subheadline.weight(.semibold)).lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
                IconView(.chevron, size: 12).rotationEffect(.degrees(90))
            }
            .foregroundStyle(Color.primary)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .accessibilityLabel(Text("bar.space.of \(model.activeSpace.name)"))
    }

    // The colours of the theme are strong (they colour a whole window on the Mac); under text they are laid pale on the ground, as on the mockup.
    private var headerGround: some View { SpaceGradient(colors: model.colors(of: model.activeSpace)).ignoresSafeArea(edges: .top) }

    private func spacePill(_ space: Space) -> some View {
        let active = space.id == model.activeSpace.id
        return Button { model.selectSpace(space.id) } label: {
            HStack(spacing: 7) {
                SpacePastille(space: space, colors: model.colors(of: space), size: 28)
                Text(verbatim: space.name).font(.subheadline).fontWeight(active ? .semibold : .regular).lineLimit(1)
            }
            .padding(.leading, Gap.s)
            .padding(.trailing, Gap.m)
            .fixedSize(horizontal: true, vertical: false)
            .frame(minHeight: 44)
            .background(active ? Color(.systemBackground).opacity(0.72) : Color.clear, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("bar.space.of \(space.name)"))
        .accessibilityAddTraits(active ? .isSelected : [])
    }

    private var searchField: some View {
        searchBox
            .padding(.horizontal, Gap.l)
            .padding(.top, Gap.m)
            .padding(.bottom, Gap.xs)
    }

    private var searchBox: some View {
        HStack(spacing: Gap.s) {
            IconView(.search, size: 17).foregroundStyle(.fieldHint)
            TextField("tabs.search", text: $query, prompt: Text("tabs.search").foregroundStyle(.fieldHint))
                .font(.subheadline)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.search)
                .focused($searching)
            if !query.isEmpty {
                Button { query = "" } label: { IconView(.close, size: 14).frame(width: 32, height: 32).contentShape(Rectangle()) }
                    .buttonStyle(.plain)
                    .foregroundStyle(.fieldHint)
                    .accessibilityLabel(Text("tabs.search.clear"))
            }
        }
        .padding(.horizontal, Gap.m)
        .frame(minHeight: 40)
        .disabled(model.activeSpaceCovered)
        .background(Color.fieldOnTint, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
    }

    // MARK: Lists

    @ViewBuilder private var content: some View {
        let searching = !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if layout.twoColumns && !searching && !model.activeSpaceCovered {
            // Each column scrolls by itself.
            HStack(spacing: 0) {
                list {
                    favoriteRow
                    pinnedSection
                }
                list {
                    todaySection
                    otherSection
                }
            }
        } else {
            list {
                if searching {
                    searchResults
                } else if model.activeSpaceCovered {
                    lockedNotice
                } else {
                    library
                }
            }
        }
    }

    private func list<Rows: View>(@ViewBuilder _ rows: () -> Rows) -> some View {
        List { rows() }
            .listStyle(.insetGrouped)
            .listSectionSpacing(layout.topBar ? .compact : .default)
            .contentMargins(.top, layout.topBar ? Gap.xs : nil, for: .scrollContent)
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
    }

    /// A locked space lists nothing: not a title, not a site, not a favourite (the lists of the model are empty; this says why).
    @ViewBuilder private var lockedNotice: some View {
        Section {
            Text("lock.sheet.locked")
            // In portrait the button at the foot unlocks.
            if layout.topBar { Button("lock.screen.unlock") { model.requestUnlock() } }
        }
    }

    @ViewBuilder private var searchResults: some View {
        let hits = model.tabsMatching(query)
        Section {
            if hits.isEmpty {
                Text("tabs.search.none").font(.subheadline).foregroundStyle(.secondaryText)
            }
            ForEach(hits) { tab in TabRowView(model: model, tab: tab, showsClose: !tab.pinned) }
        } header: {
            sectionTitle(Text("tabs.search.results \(hits.count)"))
        }
    }

    @ViewBuilder private var library: some View {
        if !layout.favoritesLast { favoriteGrid }
        pinnedSection
        todaySection
        if layout.favoritesLast { favoriteLines }
        if layout.topBar { otherSection } else { keptAndArchive }
    }

    @ViewBuilder private var favoriteGrid: some View {
        let favorites = model.favorites
        if !favorites.isEmpty {
            Section {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Gap.s), count: 4), spacing: Gap.s) {
                    ForEach(favorites) { favorite in FavoriteTile(model: model, favorite: favorite) }
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            }
        }
    }

    /// One row of low tiles, which scrolls sideways past the fourth (board IL02).
    @ViewBuilder private var favoriteRow: some View {
        let favorites = model.favorites
        if !favorites.isEmpty {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Gap.s) {
                        ForEach(favorites) { favorite in FavoriteTile(model: model, favorite: favorite, height: 36).containerRelativeFrame(.horizontal, count: 4, spacing: Gap.s) }
                    }
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } header: {
                sectionTitle(Text("command.section.favorites"))
            }
        }
    }

    @ViewBuilder private var favoriteLines: some View {
        let favorites = model.favorites
        if !favorites.isEmpty {
            Section {
                ForEach(favorites) { favorite in favoriteLine(favorite) }
            } header: {
                sectionTitle(Text("command.section.favorites"))
            }
        }
    }

    private var pinnedSection: some View {
        let pinned = model.pinnedRows()
        return Section {
            if pinned.isEmpty { Text("tabs.pinned.empty").font(.subheadline).foregroundStyle(.secondaryText) }
            ForEach(pinned) { row in
                switch row {
                case .tab(let tab): TabRowView(model: model, tab: tab)
                case .folder(let folder, let count): FolderRowView(folder: folder, count: count) { path.append(.folder(folder.id)) }
                }
            }
        } header: {
            HStack {
                sectionTitle(Text("tabs.pinned"))
                Spacer()
                Button { nameText = ""; namingFolder = true } label: { IconView(.folderPlus, size: 20).frame(width: 44, height: 32).contentShape(Rectangle()) }
                    .buttonStyle(.plain)
                    .foregroundStyle(.accentText)
                    .accessibilityLabel(Text("folder.new"))
            }
        }
    }

    @ViewBuilder private var todaySection: some View {
        let today = model.todayTabs
        if !today.isEmpty {
            Section {
                ForEach(today) { tab in TabRowView(model: model, tab: tab, showsClose: true) }
            } header: {
                HStack {
                    sectionTitle(WholeWords("tabs.today \(today.count)"))
                    Spacer()
                    Button("tabs.archive-all") { model.archiveToday() }
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.accentText)
                        .textCase(nil)
                        .frame(minHeight: 32)
                        .disabled(today.allSatisfy { model.isShown($0) })
                }
            }
        }
    }

    @ViewBuilder private var keptAndArchive: some View {
        Section {
            keptRow
            if model.historyAvailable { historyRow }
        }
        if model.archiveCount > 0 { Section { archiveRow } }
    }

    private var otherSection: some View {
        Section {
            keptRow
            if model.historyAvailable { historyRow }
            if model.archiveCount > 0 { archiveRow }
        } header: {
            sectionTitle(Text("tabs.others"))
        }
    }

    private var historyRow: some View {
        Button { path.append(.history) } label: {
            HStack(spacing: Gap.m) {
                IconView(.history, size: 22).foregroundStyle(.secondaryText)
                WholeWords("settings.history.title").font(.subheadline)
                Spacer(minLength: 8)
                IconView(.chevron, size: 16).foregroundStyle(.secondaryText)
            }
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private var keptRow: some View {
        Button { model.showKept(model.keptList) } label: {
            HStack(spacing: Gap.m) {
                IconView(.bookmark, size: 22).foregroundStyle(.secondaryText)
                libraryWords("kept.title", count: Text("kept.count \(model.bookmarks.count + model.readLaterPages.count)"))
                IconView(.chevron, size: 16).foregroundStyle(.secondaryText)
            }
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private var archiveRow: some View {
        Button { path.append(.archive) } label: {
            HStack(spacing: Gap.m) {
                IconView(.archive, size: 22).foregroundStyle(.secondaryText)
                libraryWords("archive.title", count: Text("archive.count \(model.archiveCount)"))
                IconView(.chevron, size: 16).foregroundStyle(.secondaryText)
            }
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// The name of a row of the library and what it holds: the count goes under the name at the accessibility sizes, where beside it it cut both.
    @ViewBuilder private func libraryWords(_ title: String.LocalizationValue, count: Text) -> some View {
        let held = count.font(.footnote).foregroundStyle(.secondaryText)
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: Gap.hair) {
                WholeWords(title).font(.subheadline)
                held
            }
            Spacer(minLength: 8)
        } else {
            WholeWords(title).font(.subheadline)
            Spacer(minLength: 8)
            held
        }
    }

    private func favoriteLine(_ favorite: Favorite) -> some View {
        Button { model.openFavorite(favorite) } label: {
            HStack(spacing: Gap.m) {
                SiteTile(address: favorite.url, size: 22)
                Text(verbatim: favorite.title).font(.subheadline).lineLimit(1)
                Spacer(minLength: 8)
            }
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(model.isShown(favorite) ? .isSelected : [])
        .contextMenu {
            Button(role: .destructive) { model.removeFavorite(favorite) } label: { Label { Text("tabs.remove-favorite") } icon: { IconView(.trash) } }
        }
    }

    private func sectionTitle(_ text: some View) -> some View {
        text.font(.caption.weight(.semibold)).tracking(0.6).textCase(.uppercase).foregroundStyle(.secondaryText).accessibilityAddTraits(.isHeader)
    }

    // MARK: Footer

    private var footer: some View {
        // At the accessibility sizes the two buttons stack, each the whole width: « New tab » above, « Done » under it.
        let large = typeSize.isAccessibilitySize
        let layout = large ? AnyLayout(VStackLayout(spacing: Gap.s)) : AnyLayout(HStackLayout(spacing: 10))
        return layout {
            // A locked space takes no new tab: the main button unlocks it instead of standing there greyed.
            Button { if model.activeSpaceCovered { model.requestUnlock() } else { model.newTab() } } label: {
                HStack(spacing: 6) {
                    if model.activeSpaceCovered {
                        Text("lock.screen.unlock").fontWeight(.semibold)
                    } else {
                        IconView(.plus, size: 18)
                        Text("tabs.new").fontWeight(.semibold)
                    }
                }
                // The ink is the one of the accent (white in the light scheme, a near-black blue on the lighter accent in the dark one), 4.5:1 at every hue.
                .foregroundStyle(.onAccent)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(.accentFill, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
            }
            .buttonStyle(.plain)
            Button { model.tabsSheetShown = false } label: {
                Text("tabs.done").fontWeight(.semibold).wholeWord()
                    .padding(.horizontal, 18)
                    .frame(maxWidth: large ? .infinity : nil, minHeight: 46)
                    .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: Radius.l, style: .continuous).strokeBorder(Color.primary.opacity(0.1), lineWidth: Stroke.hairline) }
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, Gap.l)
        .padding(.top, 10)
        .padding(.bottom, 6)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
}

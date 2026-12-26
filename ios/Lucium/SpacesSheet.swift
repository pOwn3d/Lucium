import LuciumKit
import SwiftUI

/// "Espaces et profils" as a sheet of its own: the context menu of a space's button and the tabs sheet open it. The settings screen holds the same list
/// as one of its pages (`SpacesList`).
struct SpacesSheet: View {
    @Bindable var model: BrowserModel

    var body: some View {
        NavigationStack {
            SpacesList(model: model) { model.spacesSheetShown = false }
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("spaces.done") { model.spacesSheetShown = false } } }
        }
        .presentationDetents([.large])
    }
}

/// "Espaces et profils" (mockup `Espaces et profils`): the spaces grouped by profile, the private tab, a new space and a new profile. A profile keeps
/// cookies and site data; several spaces can share one. It needs a navigation stack around it (the form of a space is pushed on it): the sheet makes one,
/// and so does the settings screen. `close` leaves whatever holds the list, once the person has chosen a space to browse in.
struct SpacesList: View {
    @Bindable var model: BrowserModel
    let close: () -> Void
    @Environment(\.spaceHue) private var spaceHue
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var adding = false
    @State private var editing: String?  // the id of the space being changed
    @State private var askingProfileName = false
    @State private var profileName = ""
    @State private var deletion: Space?
    @State private var profileRemoval: String?
    @State private var failure: BrowserModel.SpaceFailure?

    var body: some View {
        List {
            ForEach(model.state.profileIds, id: \.self) { profileId in profileSection(profileId) }
            Section {} footer: { Text("spaces.profile.explain").foregroundStyle(.secondaryText) }
            privateSection
            Section {
                row(icon: .plus, title: "spaces.new.space", accent: true) { adding = true }
                row(icon: .person, title: "spaces.new.profile", accent: true) {
                    profileName = ""
                    askingProfileName = true
                }
            }
        }
        .navigationTitle("spaces.title")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $adding) { SpaceForm(model: model, mode: .add) }
        .navigationDestination(item: $editing) { id in SpaceForm(model: model, mode: .edit(id)) }
        .namePrompt("spaces.new.profile", isPresented: $askingProfileName, text: $profileName, placeholder: "spaces.profile.placeholder",
                    confirm: "spaces.create", message: "spaces.profile.explain", cancel: "spaces.cancel") {
            if case .failure(let error) = model.addProfile(named: profileName) { failure = error }
        }
        .adaptiveConfirmation(Text("spaces.delete.title"), presenting: $deletion, cancel: "spaces.cancel") { space in
            [DialogChoice(Text("spaces.delete.confirm \(space.name)"), role: .destructive) {
                if case .failure(let error) = model.deleteSpace(space.id) { failure = error }
            }]
        } message: { _ in
            Text("spaces.delete.message")
        }
        .adaptiveConfirmation(Text("spaces.profile.remove.title"), presenting: $profileRemoval, cancel: "spaces.cancel") { id in
            let label = model.label(ofProfile: id)
            return [DialogChoice(Text("spaces.profile.remove.confirm \(label)"), role: .destructive) {
                Task { if case .failure(let error) = await model.removeProfile(id) { failure = error } }
            }]
        } message: { _ in
            Text("spaces.profile.remove.message")
        }
        .adaptiveAlert(Text("spaces.error.title"), presenting: $failure, close: "spaces.ok", message: { Text(Self.message(of: $0)) })
    }

    // MARK: Parts

    @ViewBuilder private func profileSection(_ profileId: String) -> some View {
        let spaces = model.state.spaces(of: profileId)
        let label = model.label(ofProfile: profileId)
        Section {
            ForEach(spaces) { space in spaceRow(space) }
            if spaces.isEmpty {
                Text("spaces.profile.empty").foregroundStyle(Color.secondaryText)
                Button("spaces.profile.remove", role: .destructive) { profileRemoval = profileId }.destructiveInk()
            }
        } header: {
            Text("spaces.profile.of \(label)").foregroundStyle(.secondaryText)
        }
    }

    private func spaceRow(_ space: Space) -> some View {
        let selected = space.id == model.activeSpace.id
        return Button {
            model.selectSpace(space.id)
            close()
        } label: {
            HStack(spacing: Gap.m) {
                SpacePastille(space: space, colors: model.colors(of: space), selected: selected)
                VStack(alignment: .leading, spacing: Gap.hair) {
                    // A name is data, never looked up in the catalogue. Colours are given as colours: a style such as `.primary` would take the tint of the button.
                    Text(verbatim: space.name).foregroundStyle(Color.primary).fontWeight(.semibold)
                    Text(model.tabCount(in: space).map(Self.count) ?? "lock.sheet.short").font(.footnote).foregroundStyle(Color.secondaryText)
                }
                Spacer(minLength: 0)
                if selected { ProjectIcon(name: .check).foregroundStyle(.accentText) }
            }
            .frame(minHeight: 44)
        }
        .accessibilityAddTraits(selected ? .isSelected : [])
        .swipeActions(edge: .trailing) {
            // At the largest sizes two worded buttons take the whole row: icons then, so that the space stays named beside them.
            if model.spaces.count > 1, !model.isCovered(space) {
                Button(role: .destructive) { deletion = space } label: { swipeLabel("spaces.delete", icon: .trash) }.tint(Color.deleting)
            }
            Button { editing = space.id } label: { swipeLabel("spaces.edit", icon: .rename) }
                // White is drawn on it: the light accent in both schemes (the dark one is 1.2:1 at a yellow hue).
                .tint(Color(SpaceAccent.accent(hue: spaceHue, dark: false)))
        }
    }

    @ViewBuilder private func swipeLabel(_ title: LocalizedStringKey, icon: Icon) -> some View {
        if typeSize.isAccessibilitySize { IconView(icon).accessibilityLabel(Text(title)) } else { Text(title) }
    }

    private var privateSection: some View {
        Section {
            Button { model.newPrivateTab() } label: {
                HStack(spacing: Gap.m) {
                    ProjectIcon(name: .privateMask, size: 18)
                        .foregroundStyle(Color(.systemBackground))
                        .frame(width: 36, height: 36)
                        .background(Color(.label), in: Circle())
                    VStack(alignment: .leading, spacing: Gap.hair) {
                        Text("spaces.private").foregroundStyle(Color.primary)
                        Text("spaces.private.detail").font(.footnote).foregroundStyle(Color.secondaryText)
                    }
                }
                .frame(minHeight: 44)
            }
            if !model.visiblePrivateTabs.isEmpty {
                Button("spaces.private.close", role: .destructive) { model.closePrivateTabs() }.destructiveInk()
            }
        }
    }

    private func row(icon: ProjectIcon.Name, title: LocalizedStringKey, accent: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: Gap.m) {
                ProjectIcon(name: icon).frame(width: 36, height: 36)
                Text(title)
            }
            .foregroundStyle(accent ? AnyShapeStyle(.accentText) : AnyShapeStyle(.primary))
            .frame(minHeight: 44)
        }
    }

    /// "1 tab", "3 tabs": a count is two keys, so that each language says it as it says it.
    static func count(_ number: Int) -> LocalizedStringKey {
        let text = String(number)
        return number == 1 ? "spaces.tabs.one" : "spaces.tabs.other \(text)"
    }

    static func message(of failure: BrowserModel.SpaceFailure?) -> LocalizedStringKey {
        switch failure {
        case .invalid(.emptyName): "spaces.error.name"
        case .invalid(.notOneEmoji): "spaces.error.emoji"
        case .invalid(.profileNameTaken): "spaces.error.profiletaken"
        case .invalid(.lastSpace): "spaces.error.last"
        case .locked: "spaces.error.locked"
        case .eraseFailed(let why): "spaces.error.erase \(why)"
        case .invalid, nil: "spaces.error.other"
        }
    }
}

/// Making a space, or changing one: its name, its emoji, its colour and its profile. A new profile is only made with a new space.
struct SpaceForm: View {
    enum Mode: Hashable {
        case add
        case edit(String)  // the id of the space: the form reads the space as it is now
    }

    @Bindable var model: BrowserModel
    let mode: Mode
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var emoji = "🧩"
    @State private var hue: Double?
    @State private var ready: ReadyTheme?  // a ready theme and a hue are two ways to colour a space: picking one clears the other
    @State private var profileTag = ""
    @State private var newProfileName = ""
    @State private var failure: BrowserModel.SpaceFailure?
    @State private var loaded = false

    private static let newProfileTag = "\u{0}new"
    private static let emojis = ["💼", "🏠", "🧩", "📚", "🎮", "🛒", "✈️", "🎓", "💡", "🎵", "🌿", "❤️", "🔧", "☕️", "🧪", "🎨"]

    var body: some View {
        Form {
            Section {
                TextField("spaces.form.name.placeholder", text: $name, prompt: Text("spaces.form.name.placeholder").foregroundStyle(.secondaryText))
            } header: {
                Text("spaces.form.name").foregroundStyle(.secondaryText)
            }
            Section {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 6), spacing: 6) {
                    ForEach(choices, id: \.self) { candidate in
                        Button { emoji = candidate } label: {
                            Text(candidate).font(.title2).frame(maxWidth: .infinity, minHeight: 44)
                                .background(candidate == emoji ? AnyShapeStyle(.accentFill.opacity(0.2)) : AnyShapeStyle(Color.clear), in: RoundedRectangle(cornerRadius: Radius.s))
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(candidate == emoji ? .isSelected : [])
                    }
                }
            } header: {
                Text("spaces.form.emoji").foregroundStyle(.secondaryText)
            }
            Section {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 8), spacing: 6) {
                    ForEach(Array(SpaceTheme.huePresets.enumerated()), id: \.offset) { index, candidate in
                        let number = ordinal(index)
                        Button {
                            hue = candidate
                            ready = nil
                        } label: {
                            Circle().fill(swatch(forHue: candidate)).frame(width: 30, height: 30)
                                .overlay { if hue == candidate { Circle().strokeBorder(.accentText, lineWidth: Stroke.ring).padding(-3) } }
                                .frame(maxWidth: .infinity, minHeight: 44)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(Text("spaces.form.color.option \(number)"))
                        .accessibilityAddTraits(hue == candidate ? .isSelected : [])
                    }
                }
            } header: {
                Text("spaces.form.color").foregroundStyle(.secondaryText)
            }
            Section {
                ReadyThemePicker(selection: $ready) { hue = nil }
            } header: {
                Text("spaces.form.ready").foregroundStyle(.secondaryText)
            } footer: {
                Text("spaces.form.ready.explain").foregroundStyle(.secondaryText)
            }
            if case .add = mode {
                Section {
                    Picker("spaces.form.profile", selection: $profileTag) {
                        ForEach(model.state.profileIds, id: \.self) { id in Text(verbatim: model.label(ofProfile: id)).tag(id) }
                        Text("spaces.new.profile").tag(Self.newProfileTag)
                    }
                    if profileTag == Self.newProfileTag { TextField("spaces.profile.placeholder", text: $newProfileName, prompt: Text("spaces.profile.placeholder").foregroundStyle(.secondaryText)) }
                } footer: {
                    Text("spaces.form.profile.explain").foregroundStyle(.secondaryText)
                }
            }
            if case .edit = mode {
                Section {
                    Picker("spaces.form.profile", selection: $profileTag) {
                        ForEach(model.state.profileIds, id: \.self) { id in Text(verbatim: model.label(ofProfile: id)).tag(id) }
                    }
                } footer: {
                    Text("spaces.form.profile.change").foregroundStyle(.secondaryText)
                }
            }
            if let failure { Section { Text(SpacesList.message(of: failure)).foregroundStyle(Color.danger) } }
        }
        .navigationTitle(mode == .add ? LocalizedStringKey("spaces.new.space") : LocalizedStringKey("spaces.edit"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("spaces.save", action: save).disabled(!canSave) } }
        .onAppear(perform: load)
    }

    private var canSave: Bool {
        BrowserState.canSaveSpace(name: name, newProfileName: mode == .add && profileTag == Self.newProfileTag ? newProfileName : nil)
    }

    /// The emojis to pick from, and the one the space wears already when it is not one of them.
    private var choices: [String] { Self.emojis.contains(emoji) ? Self.emojis : [emoji] + Self.emojis }

    /// "1", "2"…: the number of a swatch, said to VoiceOver (a colour has no name here).
    private func ordinal(_ index: Int) -> String { String(index + 1) }

    private func load() {
        guard !loaded else { return }  // the form can appear again (a sheet over it closes): what was typed stays
        loaded = true
        switch mode {
        case .add:
            hue = SpaceTheme.huePresets[0]
            profileTag = model.activeSpace.profileId
        case .edit(let id):
            guard let space = model.state.spaces.first(where: { $0.id == id }) else { return }
            name = space.name
            emoji = space.emoji
            profileTag = space.profileId
            ready = ReadyTheme.of(space)
            hue = ready == nil ? SpaceTheme.hue(of: space).flatMap { current in SpaceTheme.huePresets.first { $0 == current } } : nil
        }
    }

    private func save() {
        switch mode {
        case .add:
            let profile: BrowserModel.ProfileChoice = profileTag == Self.newProfileTag ? .new(newProfileName) : .existing(profileTag)
            finish(model.addSpace(name: name, emoji: emoji, profile: profile, hue: hue ?? SpaceTheme.huePresets[0], ready: ready).map { _ in () })
        case .edit(let id):
            // A colour that was not touched leaves the theme the Mac made as it is.
            guard let space = model.state.spaces.first(where: { $0.id == id }) else { return }
            let picked = SpaceColorEdit.patch(of: space, hue: hue, ready: ready)
            finish(model.updateSpace(id, name: name, emoji: emoji, hue: picked.hue, ready: picked.ready, profileId: profileTag))
        }
    }

    private func finish(_ result: Result<Void, BrowserModel.SpaceFailure>) {
        switch result {
        case .success: dismiss()
        case .failure(let error): failure = error
        }
    }
}

/// "Clear this site's data": asks first, erases what the profile of the space holds for the site, and says how much it erased.
struct SiteDataFlow: ViewModifier {
    @Bindable var model: BrowserModel
    @State private var erased: Int?

    func body(content: Content) -> some View {
        let profile = model.label(ofProfile: model.activeSpace.profileId)
        return content
            .adaptiveConfirmation(Text("sitedata.title"), presenting: $model.siteDataAsked, cancel: "spaces.cancel") { host in
                [DialogChoice(Text("sitedata.erase \(HostLines.unbroken(host))"), role: .destructive) { Task { erased = await model.clearSiteDataAndRetry(host: host) } }]
            } message: { host in
                Text("sitedata.message \(HostLines.unbroken(host)) \(profile)")
            }
            .adaptiveAlert(Text("sitedata.done.title"), presenting: $erased, close: "spaces.ok",
                           message: { Text($0 == 0 ? LocalizedStringKey("sitedata.done.none") : LocalizedStringKey("sitedata.done")) })
    }
}

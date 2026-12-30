import LuciumKit
import SwiftUI

/// The settings of the iPad (board IP03): the list of the pages on the left, with a search, and the page chosen on the right. The pages are the ones of
/// the phone (`SettingsScreen`), in the same order; only their arrangement differs.
struct SettingsSplitScreen: View {
    @Bindable var model: BrowserModel
    @State private var query = ""
    @State private var path: [SettingsRow] = []
    @Environment(\.locale) private var locale

    private var selected: SettingsRow { model.settingsStart ?? model.settingsLastRow }

    static func name(of row: SettingsRow) -> String.LocalizationValue {
        switch row {
        case .searchEngine: "settings.search.title"
        case .tabs: "settings.tabs.title"
        case .appearance: "settings.appearance.title"
        case .history: "settings.history.title"
        case .privacy: "settings.privacy"
        case .passwords: "settings.passwords.title"
        case .lock: "lock.settings.title"
        case .spaces: "spaces.title"
        case .licenses: "licenses.title"
        case .sync: "sync.title"
        case .about: "settings.about.title"
        case .reset: "settings.reset.button"
        }
    }

    /// The headings of the board: the last block (synchronisation and « à propos ») is one, « Autres ».
    private func header(of section: SettingsSection, hasSync: Bool) -> LocalizedStringKey? {
        switch section {
        case .sync: "settings.section.other"
        case .about: hasSync ? nil : "settings.section.other"
        default: SettingsScreen.title(of: section)
        }
    }

    static func icon(of row: SettingsRow) -> Icon? {
        switch row {
        case .searchEngine: .search
        case .tabs: .tabs
        case .appearance: .palette
        case .history: .history
        case .privacy: .shield
        case .passwords: .key
        case .lock: .lock
        case .spaces: .spaces
        case .licenses: .document
        case .sync: .sync
        case .about: .info
        case .reset: nil
        }
    }

    var body: some View {
        HStack(spacing: 0) {
            list.frame(width: 300)
            Divider()
            NavigationStack {
                SettingsPage(model: model, row: selected)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("tabs.done") { model.settingsShown = false }.keyboardShortcut(.cancelAction) } }
            }
            // A new page starts with a stack of its own: the sub-page of the one before is not kept.
            .id(selected)
        }
        // The window of the board « iPad · Réglages à deux colonnes »; a smaller screen makes it smaller.
        .frame(idealWidth: 900, idealHeight: 700)
        .onDisappear { model.settingsStart = nil }
    }

    private var list: some View {
        NavigationStack {
            List {
                let groups = SettingsScreen.groups(for: model)
                ForEach(groups) { group in
                    let rows = group.rows.filter { query.isEmpty || String(localized: Self.name(of: $0), locale: locale).localizedStandardContains(query) }
                    if !rows.isEmpty {
                        Section {
                            ForEach(rows) { row in
                                if row == .reset { ResetSettingsButton(model: model) } else { entry(row) }
                            }
                        } header: {
                            if let title = header(of: group.section, hasSync: groups.contains { $0.section == .sync }) {
                                Text(title).foregroundStyle(.tintedSecondaryText)
                            }
                        }
                    }
                }
            }
            .navigationTitle("settings.title")
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: Text("settings.search.field"))
        }
    }

    private func entry(_ row: SettingsRow) -> some View {
        let chosen = row == selected
        return Button {
            model.settingsStart = nil
            model.settingsLastRow = row
        } label: {
            HStack(spacing: 10) {
                if let icon = Self.icon(of: row) {
                    IconView(icon, size: 18).foregroundStyle(chosen ? AnyShapeStyle(.onAccent) : AnyShapeStyle(.accentText))
                }
                Text(String(localized: Self.name(of: row), locale: locale))
                    .foregroundStyle(chosen ? AnyShapeStyle(.onAccent) : AnyShapeStyle(Color.primary))
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .listRowBackground(Rectangle().fill(chosen ? AnyShapeStyle(.accentFill) : AnyShapeStyle(Color(.secondarySystemGroupedBackground))))
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }
}

import LuciumKit
import SwiftUI
import WebKit

/// « Clear browsing data »: the history, the cookies and site data, and the cache of the profile on screen, for a period, and the list of the sites that
/// keep something, each removable alone.
extension BrowserModel {
    /// Removes what was chosen, written since the start of `span`, for the profile on screen. The awake pages of that profile reload when their site data went.
    func clearBrowsingData(_ kinds: Set<BrowsingDataKind>, span: HistoryClearSpan) async {
        guard !activeSpaceCovered, !kinds.isEmpty else { return }
        if kinds.contains(.history) { clearHistory(span) }
        let types = Set(kinds.flatMap(\.websiteDataTypes))
        guard !types.isEmpty else { return }
        let profile = activeSpace.profileId
        let since = Date(timeIntervalSince1970: span.start(calendar: .current, now: clock()) / 1000)
        await dataStore(forProfile: profile).removeData(ofTypes: types, modifiedSince: max(since, .distantPast))
        for (id, view) in webViews {
            guard let tab = state.tabs.first(where: { $0.id == id }), !tab.isPrivate,
                  state.spaces.first(where: { $0.id == tab.spaceId })?.profileId == profile else { continue }
            view.reload()
        }
    }

    /// The names of the sites that keep data in the profile on screen. They tell where the person went, like the history: a lock hides them by the same
    /// rule (the space on screen, or a locked space that shares its profile).
    func sitesWithData() async -> [String] {
        guard !historyHidden else { return [] }
        let records = await dataStore(forProfile: activeSpace.profileId).dataRecords(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes())
        // The lock can have come down while WebKit was answering.
        guard !historyHidden else { return [] }
        return records.map(\.displayName).sorted()
    }
}

struct ClearDataScreen: View {
    @Bindable var model: BrowserModel
    @State private var kinds = Set(BrowsingDataKind.allCases)
    @State private var span = HistoryClearSpan.lastHour
    @State private var confirming = false
    @State private var clearing = false
    @State private var sites: [String] = []

    var body: some View {
        List {
            Section {
                Picker("cleardata.period", selection: $span) {
                    Text("history.clear.hour").tag(HistoryClearSpan.lastHour)
                    Text("history.clear.today").tag(HistoryClearSpan.today)
                    Text("history.clear.all").tag(HistoryClearSpan.all)
                }
                .frame(minHeight: 44)
                ForEach(BrowsingDataKind.allCases) { kind in
                    Toggle(Self.name(of: kind), isOn: Binding(get: { kinds.contains(kind) }, set: { on in if on { kinds.insert(kind) } else { kinds.remove(kind) } }))
                        .frame(minHeight: 44)
                }
            } footer: {
                Text("cleardata.footer \(model.profileTitle)").foregroundStyle(.secondaryText)
            }
            Section {
                Button("cleardata.action", role: .destructive) { confirming = true }
                    .frame(minHeight: 44)
                    .disabled(kinds.isEmpty || clearing)
                    .destructiveInk()
                    .adaptiveConfirmation(Text("cleardata.confirm \(model.profileTitle)"), isPresented: $confirming,
                                          choices: { [DialogChoice(Text("cleardata.action"), role: .destructive) { clear() }] },
                                          message: Text("cleardata.confirm.message"))
            }
            if !sites.isEmpty {
                Section {
                    ForEach(sites, id: \.self) { site in
                        Text(verbatim: site)
                            .swipeActions {
                                Button(role: .destructive) { forget(site) } label: { Text("history.delete") }.tint(Color.deleting)
                            }
                    }
                } header: {
                    Text("cleardata.sites").foregroundStyle(.secondaryText)
                }
            }
        }
        .navigationTitle("cleardata.title")
        .navigationBarTitleDisplayMode(.inline)
        // Read again when a lock comes or goes: leaving Lucium locks a space again under this screen.
        .task(id: model.historyHidden) { sites = await model.sitesWithData() }
    }

    private static func name(of kind: BrowsingDataKind) -> LocalizedStringKey {
        switch kind {
        case .history: "cleardata.kind.history"
        case .cookies: "cleardata.kind.cookies"
        case .cache: "cleardata.kind.cache"
        }
    }

    private func clear() {
        clearing = true
        Task {
            await model.clearBrowsingData(kinds, span: span)
            sites = await model.sitesWithData()
            clearing = false
        }
    }

    private func forget(_ site: String) {
        sites.removeAll { $0 == site }
        Task {
            _ = await model.clearSiteData(host: site)
            sites = await model.sitesWithData()
        }
    }
}

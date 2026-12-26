import LuciumKit
import SwiftUI

/// The history as a screen of its own (board HI01): the pages of the profile by day, a search, a swipe that deletes one, and « Clear… » for a span.
/// Reached from the sheet of tabs and from the iPad's sidebar; it lists what the command bar lists, through the same readers (nothing for a locked space).
struct HistoryScreen: View {
    @Bindable var model: BrowserModel
    /// What leaves the screen once a page is chosen.
    let close: () -> Void
    @State private var query = ""
    @State private var clearing = false
    @Environment(\.locale) private var locale
    @Environment(\.dynamicTypeSize) private var typeSize

    static func dayTitle(_ day: HistoryDay, locale: Locale) -> Text {
        switch day.label {
        case .today: Text("history.day.today")
        case .yesterday: Text("history.day.yesterday")
        case .weekday: Text(verbatim: day.start.formatted(Date.FormatStyle.dateTime.weekday(.wide).day().month(.wide).locale(locale)))
        case .date: Text(verbatim: day.start.formatted(Date.FormatStyle(date: .long, time: .omitted).locale(locale)))
        }
    }

    var body: some View {
        let entries = model.historyEntries(matching: query, limit: HistoryBook.maxEntriesPerProfile)
        List {
            if entries.isEmpty {
                Text(query.isEmpty ? "history.empty" : "kept.none").font(.subheadline).foregroundStyle(.secondaryText)
            }
            ForEach(HistoryDay.group(entries, calendar: .current, now: model.clock())) { day in
                Section {
                    ForEach(day.entries) { entry in row(entry) }
                } header: {
                    Self.dayTitle(day, locale: locale).font(.footnote.weight(.semibold)).textCase(.uppercase).foregroundStyle(.secondaryText)
                        .accessibilityAddTraits(.isHeader)
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("settings.history.title")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, prompt: Text("history.search"))
        .toolbar {
            ToolbarItem(placement: .bottomBar) {
                Button("history.clear") { clearing = true }
                    .tint(Color.danger)
                    .disabled(model.historyCount == 0)
                    .adaptiveConfirmation(Text("settings.history.clear.title \(model.profileTitle)"), isPresented: $clearing, choices: {
                        [DialogChoice(Text("history.clear.hour"), role: .destructive) { model.clearHistory(.lastHour) },
                         DialogChoice(Text("history.clear.today"), role: .destructive) { model.clearHistory(.today) },
                         DialogChoice(Text("history.clear.all"), role: .destructive) { model.clearHistory(.all) }]
                    })
            }
        }
    }

    private func row(_ entry: HistoryEntry) -> some View {
        let host = AddressResolver.host(of: entry.url)
        let time = Date(timeIntervalSince1970: entry.lastVisitAt / 1000).formatted(Date.FormatStyle(date: .omitted, time: .shortened).locale(locale))
        let large = typeSize.isAccessibilitySize
        return Button {
            model.open(entry.url)
            close()
        } label: {
            HStack(alignment: large ? .top : .center, spacing: Gap.m) {
                SiteTile(address: entry.url, size: 22)
                VStack(alignment: .leading, spacing: Gap.hair) {
                    if entry.title.isEmpty { HostText(host: host).font(.subheadline) } else { Text(verbatim: entry.title).font(.subheadline) }
                    // At the largest sizes the domain is the part to keep: one line cut at its end, and the time is only spoken.
                    Text(verbatim: large ? host : "\(host) · \(time)").font(.footnote).foregroundStyle(.secondaryText).lineLimit(1).truncationMode(.tail)
                }
                Spacer(minLength: 8)
            }
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityValue(Text(verbatim: time))
        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
            Button("history.delete", role: .destructive) { model.forgetHistoryEntry(entry) }.tint(Color.deleting)
        }
        .contextMenu { Button("command.history.forget", role: .destructive) { model.forgetHistoryEntry(entry) } }
        .accessibilityAction(named: Text("history.delete")) { model.forgetHistoryEntry(entry) }
    }
}

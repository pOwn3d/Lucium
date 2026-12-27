import Foundation

/// The history list of the command bar: its pages by day, the address cut only where it can be. A swipe deletes one page at once; only « Clear… » asks
/// first (HistoryScreen.swift).
public struct HistoryDay: Equatable, Identifiable, Sendable {
    /// `weekday` is a day of the last week, told with its name; `date` an older one, told by its date alone.
    public enum Label: Equatable, Sendable { case today, yesterday, weekday, date }

    /// Midnight of the day, in the calendar of the phone.
    public let start: Date
    public let label: Label
    public var entries: [HistoryEntry]
    public var id: Date { start }

    /// The most recent day first; inside a day the order given is kept (the best match first when the person typed something).
    public static func group(_ entries: [HistoryEntry], calendar: Calendar, now: Double) -> [HistoryDay] {
        let today = calendar.startOfDay(for: Date(timeIntervalSince1970: now / 1000))
        let yesterday = calendar.date(byAdding: .day, value: -1, to: today)
        let days = Dictionary(grouping: entries) { calendar.startOfDay(for: Date(timeIntervalSince1970: $0.lastVisitAt / 1000)) }
        let weekAgo = calendar.date(byAdding: .day, value: -6, to: today) ?? today
        return days.keys.sorted(by: >).map { start in
            HistoryDay(start: start, label: start == today ? .today : start == yesterday ? .yesterday : start >= weekAgo ? .weekday : .date, entries: days[start] ?? [])
        }
    }
}

public enum HostLines {
    /// The ways to write a host name, the one to prefer first: on one line, on two lines cut after a dot, one part per line. A line never ends
    /// anywhere but after a dot; the screen truncates the end when none of them fits.
    public static func candidates(_ host: String) -> [String] {
        let dots = host.indices.filter { host[$0] == "." && host.index(after: $0) < host.endIndex }.map { host.index(after: $0) }
        var found = [host]
        found += dots.reversed().map { "\(host[..<$0])\n\(host[$0...])" }
        if dots.count > 1 {
            let parts = zip([host.startIndex] + dots, dots + [host.endIndex]).map { String(host[$0..<$1]) }
            found.append(parts.joined(separator: "\n"))
        }
        return found
    }

    /// The same promise for a host written inside a sentence, where no view can choose the cut: word joiners keep each part whole (no hyphen, not even
    /// after a real one) and a zero-width space lets the line end after a dot. A part longer than the line is still cut by the system, without a hyphen.
    /// For display only: the text is no longer the host, so never compare, open or copy it.
    public static func unbroken(_ host: String) -> String {
        // An address that is not one (the words a person typed) keeps the breaks between its words.
        if host.contains(" ") { return host }
        return host.split(separator: ".", omittingEmptySubsequences: false)
            .map { part in part.map(String.init).joined(separator: "\u{2060}") }
            .joined(separator: ".\u{200B}")
    }
}

/// What « Clear… » of the history screen offers: the last hour, the day under way, or all of it.
public enum HistoryClearSpan: CaseIterable, Sendable {
    case lastHour, today, all

    /// The first moment, in milliseconds, of what is cleared.
    public func start(calendar: Calendar, now: Double) -> Double {
        switch self {
        case .lastHour: now - 3_600_000
        case .today: calendar.startOfDay(for: Date(timeIntervalSince1970: now / 1000)).timeIntervalSince1970 * 1000
        case .all: 0
        }
    }
}

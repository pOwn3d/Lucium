import Foundation

/// The history list of the command bar: its pages by day, the address cut only where it can be, and the deletion that asks first.
public struct HistoryDay: Equatable, Identifiable, Sendable {
    public enum Label: Equatable, Sendable { case today, yesterday, date }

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
        return days.keys.sorted(by: >).map { start in
            HistoryDay(start: start, label: start == today ? .today : start == yesterday ? .yesterday : .date, entries: days[start] ?? [])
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
}

/// The deletion by swipe waits here for a yes: nothing goes until `confirm`.
public struct HistoryForgetting: Equatable, Sendable {
    public private(set) var pending: HistoryEntry?

    public init() {}

    public mutating func ask(_ entry: HistoryEntry) { pending = entry }
    public mutating func cancel() { pending = nil }
    public mutating func confirm() -> HistoryEntry? {
        defer { pending = nil }
        return pending
    }
}

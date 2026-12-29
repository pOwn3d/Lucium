import Foundation

/// One line of the list of downloads.
public struct DownloadItem: Equatable, Identifiable, Codable, Sendable {
    public enum Phase: String, Equatable, Codable, Sendable { case running, finished, failed, cancelled }

    public let id: String
    /// The name of the file in the downloads folder; empty until the destination is chosen.
    public var fileName: String
    /// The host the file comes from (never the whole address: it may carry a token), or "" for a page saved as PDF.
    public var source: String
    /// The space whose page asked for the file: a space the lock covers shows none of its lines (what a file is called and where it comes from tells what
    /// was being read). "" when no space is known.
    public var spaceId: String
    public var phase: Phase
    public var receivedBytes: Int64
    /// The size announced by the server, or 0 when it did not say.
    public var totalBytes: Int64
    /// What went wrong, when `phase` is `.failed` (the system's own words: data, not a text of the interface).
    public var failure: String?
    /// Whether WebKit gave back what a resumption needs.
    public var canResume: Bool
    /// Asked by a private tab: the line is never written to disk and goes with the last private tab.
    public var isPrivate = false
    /// Whether the file of this name in the folder is still the one of this line. False once its partial file is gone, or another line took the name:
    /// removing such a line must not touch the file. Nil in a list written before the flag existed.
    public var ownsFile: Bool?

    /// Whether the line may open or remove the file it names.
    public var holdsFile: Bool { !fileName.isEmpty && ownsFile != false }

    /// How far the download is, from 0 to 1; `nil` while the size is unknown.
    public var fraction: Double? {
        switch phase {
        case .finished: 1
        case .running, .failed, .cancelled: totalBytes > 0 ? min(1, max(0, Double(receivedBytes) / Double(totalBytes))) : nil
        }
    }
}

/// The downloads of this session, newest first. The Mac keeps the same list for the session only (the files stay on the disk).
///
/// A download that ended is final: WebKit may still report a failure after a cancellation, or a last progress after the end, and that must not
/// turn a finished line into a running one or a cancelled one into a failed one.
public struct DownloadList: Equatable, Sendable {
    public private(set) var items: [DownloadItem] = []
    /// The file the list is kept in from one launch to the next.
    public static let fileName = "downloads.json"

    public init() {}

    public func item(_ id: String) -> DownloadItem? { items.first { $0.id == id } }
    public var runningCount: Int { items.filter { $0.phase == .running }.count }
    public var runningItems: [DownloadItem] { items.filter { $0.phase == .running } }
    /// Whether the list holds a line that is not running (what "Clear" removes).
    public var hasEnded: Bool { items.contains { $0.phase != .running } }

    /// A download starts: it goes to the top.
    public mutating func begin(id: String, source: String, spaceId: String = "", isPrivate: Bool = false) {
        guard item(id) == nil else { return }
        items.insert(DownloadItem(id: id, fileName: "", source: source, spaceId: spaceId, phase: .running, receivedBytes: 0, totalBytes: 0, failure: nil,
                                  canResume: false, isPrivate: isPrivate), at: 0)
    }

    /// The lines the person may see: those of the spaces `isCovered` does not name. Everything that shows downloads reads this, never `items`.
    public func visible(hiding isCovered: (String) -> Bool) -> [DownloadItem] {
        items.filter { !isCovered($0.spaceId) }
    }

    /// The destination is chosen. Also used when a download is resumed under the same line.
    /// An older line of the same name (the volume does not tell `a.pdf` from `A.PDF`) no longer owns the file: a name is only given again when nothing
    /// is at it.
    public mutating func named(id: String, fileName: String) {
        guard item(id) != nil else { return }
        for index in items.indices where items[index].id != id && items[index].fileName.lowercased() == fileName.lowercased() {
            drop(at: index)
        }
        change(id) {
            $0.fileName = fileName
            $0.ownsFile = true
        }
    }

    /// The file of a line is gone (its partial file was removed, or never written).
    public mutating func lostFile(id: String) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        drop(at: index)
    }

    /// Without its file there is nothing to resume into either.
    private mutating func drop(at index: Int) {
        items[index].ownsFile = false
        items[index].canResume = false
    }

    public mutating func progress(id: String, received: Int64, total: Int64) {
        change(id, onlyWhileRunning: true) {
            $0.receivedBytes = max(0, received)
            $0.totalBytes = max(0, total)
        }
    }

    /// The download is done. `size` is the size of the file that was written, when it could be read: it is the truth, and it is the only size a small
    /// file has, WebKit publishing no progress at all for a download that ends at once.
    public mutating func finish(id: String, size: Int64? = nil) {
        change(id, onlyWhileRunning: true) {
            $0.phase = .finished
            $0.failure = nil
            if let size, size >= 0 {
                $0.receivedBytes = size
                $0.totalBytes = size
            } else if $0.totalBytes > 0 {
                $0.receivedBytes = $0.totalBytes
            }
        }
    }

    public mutating func fail(id: String, message: String, canResume: Bool) {
        change(id, onlyWhileRunning: true) {
            $0.phase = .failed
            $0.failure = message
            $0.canResume = canResume
        }
    }

    public mutating func cancel(id: String) {
        change(id, onlyWhileRunning: true) {
            $0.phase = .cancelled
            $0.canResume = false
        }
    }

    /// A failed line starts again (a resumption): it is running, with what it had received.
    public mutating func resumed(id: String) {
        guard let index = items.firstIndex(where: { $0.id == id }), items[index].phase == .failed else { return }
        items[index].phase = .running
        items[index].failure = nil
        items[index].canResume = false
    }

    /// The lines of private tabs go (the last private tab was closed).
    public mutating func forgetPrivate() { items.removeAll { $0.isPrivate } }

    /// What is written to disk: nothing of a private tab.
    public var kept: [DownloadItem] { items.filter { !$0.isPrivate } }

    /// Whether what is on disk no longer says the list as it is. The bytes received do not count: they change many times a second.
    public func differsOnDisk(from earlier: DownloadList) -> Bool {
        func written(_ list: DownloadList) -> [String] { list.kept.map { "\($0.id)\u{0}\($0.phase.rawValue)\u{0}\($0.fileName)\u{0}\($0.canResume)\u{0}\($0.holdsFile)" } }
        return written(self) != written(earlier)
    }

    /// The list of a previous run. A line that was running then did not survive it: it failed, and can be taken up again only when `resumable` holds
    /// what a resumption needs.
    public init(restoring kept: [DownloadItem], resumable: (String) -> Bool) {
        var owned: Set<String> = []  // newest first: the first line of a name is the one whose file is there
        items = kept.filter { !$0.isPrivate }.map { line in
            var line = line
            // A list written before `ownsFile`: a line that was running has its partial file; one that had failed for good had it removed.
            if line.ownsFile == nil, line.phase == .running { line.ownsFile = true }
            if line.ownsFile == nil, line.phase == .failed, !line.canResume, !resumable(line.id) { line.ownsFile = false }
            if line.phase == .running { line.phase = .failed }
            if line.holdsFile, !owned.insert(line.fileName.lowercased()).inserted { line.ownsFile = false }
            line.canResume = line.phase == .failed && line.ownsFile != false && resumable(line.id)
            return line
        }
    }

    /// A failed line has what a resumption needs.
    public mutating func canBeResumed(id: String) {
        guard let index = items.firstIndex(where: { $0.id == id }), items[index].phase == .failed else { return }
        items[index].canResume = true
    }

    public mutating func remove(id: String) { items.removeAll { $0.id == id } }

    /// Removes the lines that are not running. The files stay where they are.
    public mutating func clearEnded() { items.removeAll { $0.phase != .running } }

    private mutating func change(_ id: String, onlyWhileRunning: Bool = false, _ edit: (inout DownloadItem) -> Void) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        if onlyWhileRunning, items[index].phase != .running { return }
        edit(&items[index])
    }
}

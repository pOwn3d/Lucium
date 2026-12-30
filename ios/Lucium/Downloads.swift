import LuciumKit
import SwiftUI
import WebKit

/// The downloads of the application: what WebKit hands over (`WKDownload`), where the files go, and the list the person sees. A file is written in
/// `Documents/Downloads`, which the Files app shows (`UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`): "On My iPhone › Lucium › Downloads".
/// From there the person opens it, shares it, or moves it where they like. Nothing leaves the phone by our hand, and no download starts unless a
/// page, a link or a response asks for one (the person's own navigation).
///
/// The decisions are pure and live in `LuciumKit` (`DownloadPolicy`, `FileNames`, `UniqueFileName`, `DownloadList`); this class only carries them out.
@MainActor @Observable
final class DownloadsModel: NSObject, WKDownloadDelegate {
    /// What the strip above the bottom bar says.
    enum Strip: Equatable {
        case running(name: String, fraction: Double?, more: Int)
        case saved(name: String)
        case failed(name: String)

        /// The file the strip speaks of.
        var name: String {
            switch self {
            case .running(let name, _, _), .saved(let name), .failed(let name): name
            }
        }
    }

    private(set) var list = DownloadList() {
        didSet { if list.differsOnDisk(from: oldValue) { write() } }
    }
    /// The file the person is asked about; nil when nothing waits for an answer.
    private(set) var question: DownloadQuestion?
    @ObservationIgnored private var questionAnswer: CheckedContinuation<Bool, Never>?
    /// How the person is asked. The tests answer by themselves.
    @ObservationIgnored var ask: (@MainActor (DownloadQuestion) async -> Bool)?
    /// A web view of the profile of a space, to take up a download whose tab is gone.
    @ObservationIgnored var viewForResume: (String) -> WKWebView? = { _ in nil }
    /// Where the list and what a resumption needs are kept; nil: this run only.
    @ObservationIgnored let storage: URL?
    /// Whether a space is covered by the lock (`BrowserModel` gives the real answer). The lines of a covered space are not shown anywhere.
    @ObservationIgnored var isCovered: (String) -> Bool = { _ in false }
    var sheetShown = false
    /// Something the person asked for went wrong on the disk (a file that could not be removed, a folder that could not be made).
    private(set) var problem: String?
    /// The line of the list whose end the strip announces, for a few seconds.
    private(set) var announced: String?
    let directory: URL

    /// What the application holds for a download that is under way (or failed with something to resume from).
    private struct Live {
        let id: String
        /// Kept: nothing else holds a `WKDownload`, and one that is let go is cancelled.
        let download: WKDownload
        weak var origin: WKWebView?
        var destination: URL?
        var resumeData: Data?
        var observers: [NSKeyValueObservation] = []
    }

    @ObservationIgnored private var live: [ObjectIdentifier: Live] = [:]
    /// The names promised to downloads that have not written their file yet, in lower case (the volume does not tell `a.pdf` from `A.PDF`).
    @ObservationIgnored private var reserved: Set<String> = []
    @ObservationIgnored private var announceTask: Task<Void, Never>?
    @ObservationIgnored private let announceFor: Duration

    init(directory: URL, storage: URL? = nil, announceFor: Duration = .seconds(5)) {
        self.directory = directory
        self.storage = storage
        self.announceFor = announceFor
        super.init()
        restore()
    }

    // MARK: Asking

    /// The answer of the person to the question on screen.
    func answer(_ yes: Bool) {
        question = nil
        questionAnswer?.resume(returning: yes)
        questionAnswer = nil
    }

    /// The question on screen does not outlive the lock of its space (or of the application): it goes, and the answer is no.
    func refuseCoveredQuestion() {
        if let question, isCovered(question.spaceId) { answer(false) }
    }

    /// One question at a time: a file that comes while another waits for its answer is refused, so a page cannot pile them up.
    /// A file that answers once its space is covered is refused without a question: nobody is there to be asked.
    private func confirmed(_ next: DownloadQuestion) async -> Bool {
        guard !isCovered(next.spaceId) else { return false }
        if let ask { return await ask(next) }
        guard question == nil else { return false }
        return await withCheckedContinuation { continuation in
            question = next
            questionAnswer = continuation
        }
    }

    // MARK: What is kept

    private var listFile: URL? { storage?.appending(path: DownloadList.fileName) }
    private func resumeFile(_ id: String) -> URL? { storage?.appending(path: "\(id).resume") }

    private func restore() {
        guard let listFile, FileManager.default.fileExists(atPath: listFile.path) else { return }
        do {
            let kept = try JSONDecoder().decode([DownloadItem].self, from: Data(contentsOf: listFile))
            list = DownloadList(restoring: kept) { id in resumeFile(id).map { FileManager.default.fileExists(atPath: $0.path) } ?? false }
        } catch {
            report("the list of downloads cannot be read, it starts empty: \(error)")
        }
    }

    private func write() {
        guard let storage, let listFile else { return }
        do {
            try FileManager.default.createDirectory(at: storage, withIntermediateDirectories: true)
            try JSONEncoder().encode(list.kept).write(to: listFile, options: .atomic)
        } catch {
            report("the list of downloads was not written: \(error)")
        }
    }

    private func keep(resumeData data: Data, id: String) {
        guard let storage, let file = resumeFile(id), list.item(id)?.isPrivate == false else { return }
        do {
            try FileManager.default.createDirectory(at: storage, withIntermediateDirectories: true)
            try data.write(to: file, options: .atomic)
        } catch {
            report("what a download needs to resume was not written: \(error)")
        }
    }

    private func forgetResumeData(_ id: String) {
        guard let file = resumeFile(id), FileManager.default.fileExists(atPath: file.path) else { return }
        do { try FileManager.default.removeItem(at: file) } catch { report("the resumption data of a download was not removed: \(error)") }
    }

    /// The last private tab is closed: nothing of what it downloaded stays in the list (the files stay where they were put).
    func forgetPrivate() {
        for item in list.items where item.isPrivate && item.phase == .running { cancel(item.id) }
        list.forgetPrivate()
    }

    /// The application is about to be suspended for good: what runs is stopped with what a resumption needs, and kept.
    func suspendRunning() async {
        for (key, entry) in live where list.item(entry.id)?.phase == .running {
            list.fail(id: entry.id, message: String(localized: "download.failed.connection-lost"), canResume: false)
            let data = await entry.download.cancel()
            guard let data else { removePartialFile(of: entry); discard(key); continue }
            live[key]?.resumeData = data
            keep(resumeData: data, id: entry.id)
            list.canBeResumed(id: entry.id)
        }
    }

    /// The folder of the downloads: the one the Files app shows.
    static func defaultDirectory() -> URL {
        URL.documentsDirectory.appending(path: "Downloads", directoryHint: .isDirectory)
    }

    // MARK: What the screen shows

    /// The lines of the list the person may see: none of a space the lock covers.
    var visibleItems: [DownloadItem] { list.visible(hiding: isCovered) }
    /// Whether "Clear list" has something to clear.
    var hasEndedVisible: Bool { visibleItems.contains { $0.phase != .running } }

    /// The strip: the download that runs (with how many others), else the end that was just announced.
    var strip: Strip? {
        let running = visibleItems.filter { $0.phase == .running }
        if let lead = running.first {
            return .running(name: label(of: lead), fraction: lead.fraction, more: running.count - 1)
        }
        if let id = announced, let item = visibleItems.first(where: { $0.id == id }) {
            switch item.phase {
            case .finished: return .saved(name: label(of: item))
            case .failed: return .failed(name: label(of: item))
            case .running, .cancelled: return nil
            }
        }
        return nil
    }

    /// The line the strip announces, when it failed and can be taken up again.
    var resumableAnnounced: String? {
        guard let id = announced, let item = visibleItems.first(where: { $0.id == id }), item.phase == .failed, item.canResume else { return nil }
        return id
    }

    /// Why a download failed, in the language of the interface for the failures of a network: the system's own words stay in the language of the
    /// system, which may not be the application's. Anything else keeps them.
    static func failureMessage(_ error: Error) -> String {
        switch LoadFailure.classify(error as NSError)?.kind {
        case .offline: String(localized: "download.failed.offline")
        case .connectionLost: String(localized: "download.failed.connection-lost")
        case .timedOut: String(localized: "download.failed.timed-out")
        case .cannotConnect, .hostNotFound: String(localized: "download.failed.unreachable")
        default: error.localizedDescription
        }
    }

    /// How a line is called: its file, else where it comes from (the file is not named until the server has answered).
    func label(of item: DownloadItem) -> String {
        if !item.fileName.isEmpty { return item.fileName }
        return item.source.isEmpty ? String(localized: "download.fallback-name") : item.source
    }

    /// The file of a finished line, when it is still where it was put.
    func fileURL(of item: DownloadItem) -> URL? {
        guard item.phase == .finished, item.holdsFile, let url = inside(item.fileName), FileManager.default.fileExists(atPath: url.path) else { return nil }
        return url
    }

    // MARK: A download starts

    /// A navigation became a download (`didBecome`): the application takes it over. `spaceId` is the space of the page that asked.
    func adopt(_ download: WKDownload, spaceId: String = "", isPrivate: Bool = false) {
        download.delegate = self
        let id = UUID().uuidString.lowercased()
        var entry = Live(id: id, download: download, origin: download.webView)
        entry.observers = observe(download.progress, id: id)
        live[ObjectIdentifier(download)] = entry
        list.begin(id: id, source: AddressResolver.host(of: download.originalRequest?.url?.absoluteString ?? ""), spaceId: spaceId,
                   isPrivate: isPrivate)
    }

    private func observe(_ progress: Progress, id: String) -> [NSKeyValueObservation] {
        // KVO answers on whatever thread WebKit uses: the numbers are read there, and the change is made on the main actor.
        let changed: @Sendable (Progress, Any) -> Void = { [weak self] progress, _ in
            let received = progress.completedUnitCount
            let total = progress.totalUnitCount
            Task { @MainActor in self?.list.progress(id: id, received: received, total: total) }
        }
        return [progress.observe(\.completedUnitCount, options: [.initial], changeHandler: changed),
                progress.observe(\.totalUnitCount, options: [], changeHandler: changed)]
    }

    // MARK: WKDownloadDelegate

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        guard let entry = live[ObjectIdentifier(download)] else { return nil }
        // A resumption keeps the file it was writing.
        if let destination = entry.destination { return destination }
        let name = FileNames.suggested(suggestedFilename, fallback: String(localized: "download.fallback-name"))
        let wanted = DownloadQuestion(name: name, host: AddressResolver.host(of: response.url?.absoluteString ?? ""), expectedLength: response.expectedContentLength,
                                      spaceId: list.item(entry.id)?.spaceId ?? "")
        let accepted = await confirmed(wanted)
        // Cancelled or removed while the question was on screen: nothing is written.
        guard live[ObjectIdentifier(download)] != nil, list.item(entry.id)?.phase == .running else { return nil }
        guard accepted else {
            discard(ObjectIdentifier(download))
            list.remove(id: entry.id)
            return nil
        }
        do {
            let destination = try claim(suggestedFilename)
            live[ObjectIdentifier(download)]?.destination = destination
            list.named(id: entry.id, fileName: destination.lastPathComponent)
            return destination
        } catch {
            end(download, failure: "the folder of the downloads is not usable: \(error)", message: error.localizedDescription)
            return nil
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let entry = live.removeValue(forKey: ObjectIdentifier(download)) else { return }
        list.finish(id: entry.id, size: entry.destination.flatMap(fileSize(of:)))
        forgetResumeData(entry.id)
        if let name = list.item(entry.id)?.fileName { release(name) }
        announce(entry.id)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let key = ObjectIdentifier(download)
        guard let entry = live[key] else { return }
        // A line that already ended (cancelled by the person) is not told again: WebKit reports the cancellation as a failure.
        guard list.item(entry.id)?.phase == .running else { discard(key); return }
        let canResume = resumeData != nil
        if let resumeData { keep(resumeData: resumeData, id: entry.id) }
        live[key]?.resumeData = canResume ? resumeData : nil
        list.fail(id: entry.id, message: Self.failureMessage(error), canResume: canResume)
        print("[downloads] \(entry.destination?.lastPathComponent ?? "a download") failed: \(error)")
        if !canResume { removePartialFile(of: entry) }
        if !canResume { discard(key) }
        announce(entry.id)
    }

    // MARK: What the person does

    func cancel(_ id: String) {
        guard let key = live.first(where: { $0.value.id == id })?.key, let entry = live[key], list.item(id)?.phase == .running else { return }
        // The line ends first, so that the failure WebKit reports next does not read as one.
        list.cancel(id: id)
        entry.download.cancel { _ in }
        removePartialFile(of: entry)
        discard(key)
    }

    /// Starts a failed download again from what was received, in the same line.
    func resume(_ id: String) async {
        guard let item = list.item(id), item.phase == .failed, item.canResume else { return }
        let held = live.first(where: { $0.value.id == id })
        var data = held?.value.resumeData
        if data == nil, let file = resumeFile(id), FileManager.default.fileExists(atPath: file.path) {
            do { data = try Data(contentsOf: file) } catch { report("what the download needs to resume cannot be read: \(error)") }
        }
        // The tab the download came from, else a page of the same profile: WebKit resumes from the cookies of that view.
        guard let data, let origin = held?.value.origin ?? viewForResume(item.spaceId) else { return }
        list.resumed(id: id)
        if let held { live[held.key] = nil }
        let download = await origin.resumeDownload(fromResumeData: data)
        download.delegate = self
        var next = Live(id: id, download: download, origin: origin)
        next.destination = held?.value.destination ?? inside(item.fileName)
        next.observers = observe(download.progress, id: id)
        live[ObjectIdentifier(download)] = next
    }

    func remove(_ id: String) {
        if let key = live.first(where: { $0.value.id == id })?.key, let entry = live[key] {
            if list.item(id)?.phase == .running { entry.download.cancel { _ in } }
            removePartialFile(of: entry)
            discard(key)
        }
        if let item = list.item(id), item.holdsFile {
            release(item.fileName)
            // The partial file of a line of an earlier run, which nothing holds any more.
            if item.phase == .failed, let url = inside(item.fileName), FileManager.default.fileExists(atPath: url.path) {
                do { try FileManager.default.removeItem(at: url) } catch { report("the partial file \(item.fileName) was not removed: \(error)") }
            }
        }
        forgetResumeData(id)
        list.remove(id: id)
    }

    /// Removes the file of a line, and the line.
    func deleteFile(_ id: String) {
        guard let item = list.item(id) else { return }
        if item.phase == .finished, item.holdsFile, let url = inside(item.fileName) {
            do {
                try FileManager.default.removeItem(at: url)
            } catch {
                report("the file \(item.fileName) was not removed: \(error)")
                return
            }
        }
        remove(id)
    }

    /// Clears the lines the person sees that are not running: a line of a covered space is not theirs to clear from here.
    func clearEnded() {
        for item in visibleItems where item.phase != .running { remove(item.id) }
    }

    // MARK: A page saved as PDF

    /// Writes the PDF of a page in the folder of the downloads, as one more line of the list. The name comes from the title of the page.
    func save(pdf: Data, title: String?, host: String, spaceId: String = "") {
        let id = UUID().uuidString.lowercased()
        list.begin(id: id, source: host, spaceId: spaceId)
        do {
            let destination = try claim(PageShare.pdfFileName(title: title, fallback: host.isEmpty ? "page" : host))
            list.named(id: id, fileName: destination.lastPathComponent)
            do {
                try pdf.write(to: destination, options: .atomic)
            } catch {
                release(destination.lastPathComponent)
                list.lostFile(id: id)
                list.fail(id: id, message: error.localizedDescription, canResume: false)
                report("the PDF \(destination.lastPathComponent) was not written: \(error)")
                announce(id)
                return
            }
            release(destination.lastPathComponent)
            list.progress(id: id, received: Int64(pdf.count), total: Int64(pdf.count))
            list.finish(id: id)
        } catch {
            list.fail(id: id, message: error.localizedDescription, canResume: false)
            report("the folder of the downloads is not usable: \(error)")
        }
        announce(id)
    }

    /// A PDF that could not even be made: the page said no.
    func failPDF(host: String, error: Error, spaceId: String = "") {
        let id = UUID().uuidString.lowercased()
        list.begin(id: id, source: host, spaceId: spaceId)
        list.fail(id: id, message: error.localizedDescription, canResume: false)
        report("the page could not be made into a PDF: \(error)")
        announce(id)
    }

    // MARK: Files

    /// A free name in the folder for what the page suggested, cleaned; the folder is made if it is not there. The name is held until the file is written.
    func claim(_ suggested: String) throws -> URL {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let name = FileNames.suggested(suggested, fallback: String(localized: "download.fallback-name"))
        let unique = UniqueFileName.next(name) { candidate in
            reserved.contains(candidate.lowercased()) || FileManager.default.fileExists(atPath: directory.appending(path: candidate).path)
        }
        reserved.insert(unique.lowercased())
        return directory.appending(path: unique)
    }

    private func release(_ name: String) { reserved.remove(name.lowercased()) }

    /// The size of a file that was written, read from the file (not a timestamp: nothing to declare in the privacy manifest).
    private func fileSize(of url: URL) -> Int64? {
        do {
            return try url.resourceValues(forKeys: [.fileSizeKey]).fileSize.map(Int64.init)
        } catch {
            print("[downloads] the size of \(url.lastPathComponent) cannot be read, the last progress stands: \(error)")
            return nil
        }
    }

    /// The file of a name of the list, only when it is inside the folder of the downloads (nothing outside it is ever read or removed).
    func inside(_ name: String) -> URL? {
        guard !name.isEmpty, !name.contains("/") else { return nil }
        let url = directory.appending(path: name).standardizedFileURL
        return url.path.hasPrefix(directory.standardizedFileURL.path + "/") ? url : nil
    }

    private func removePartialFile(of entry: Live) {
        // A line whose name went to another file has nothing of its own at that path any more.
        guard let destination = entry.destination, list.item(entry.id)?.holdsFile != false else { return }
        release(destination.lastPathComponent)
        if let url = inside(destination.lastPathComponent), FileManager.default.fileExists(atPath: url.path) {
            do { try FileManager.default.removeItem(at: url) } catch {
                report("the partial file \(destination.lastPathComponent) was not removed: \(error)")
                return
            }
        }
        list.lostFile(id: entry.id)
    }

    private func discard(_ key: ObjectIdentifier) { live[key] = nil }

    /// A download that cannot start (or go on): its line fails, with the reason for the log and the words for the person.
    private func end(_ download: WKDownload, failure: String, message: String) {
        let key = ObjectIdentifier(download)
        guard let entry = live[key] else { return }
        list.fail(id: entry.id, message: message, canResume: false)
        report(failure)
        discard(key)
        announce(entry.id)
    }

    private func announce(_ id: String) {
        announced = id
        announceTask?.cancel()
        announceTask = Task { [weak self, announceFor] in
            do { try await Task.sleep(for: announceFor) } catch { return }  // cancelled: a newer end owns the strip
            if self?.announced == id { self?.announced = nil }
        }
    }

    /// Something could not be done on the disk: the failure is logged where it happened, and kept for the screen and the tests.
    func report(_ message: String) {
        problem = message
        print("[downloads] \(message)")
    }

    func dismissProblem() { problem = nil }
}

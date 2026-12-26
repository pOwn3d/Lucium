import LuciumKit
import QuickLook
import SwiftUI

/// The line above the bottom bar while a file comes in, and for a few seconds after it ends. A tap opens the list. No icon: the progress bar and
/// the words are enough.
struct DownloadStrip: View {
    let downloads: DownloadsModel
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        if let strip = downloads.strip {
            let failed = if case .failed = strip { true } else { false }
            // At the largest sizes the name has a line of its own, what happened to it goes under, and « Retry » takes none of their width.
            let large = typeSize.isAccessibilitySize
            let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: Gap.xs)) : AnyLayout(HStackLayout(spacing: Gap.s))
            layout {
                Button { downloads.sheetShown = true } label: {
                    VStack(alignment: .leading, spacing: Gap.xs) {
                        HStack(spacing: Gap.s) {
                            // A failure does not look like a success: its picture and the red.
                            if failed { IconView(.alert, size: 16).foregroundStyle(Color.danger) }
                            if large {
                                // The name of a file is data, not a text of the interface.
                                Text(verbatim: strip.name).font(.footnote).lineLimit(2).truncationMode(.middle)
                            } else {
                                text(of: strip).font(.footnote).foregroundStyle(failed ? Color.danger : Color.primary)
                                    .lineLimit(1).truncationMode(.middle)
                            }
                            Spacer(minLength: 0)
                            if !large { others(of: strip) }
                        }
                        if large {
                            status(of: strip).font(.footnote).foregroundStyle(failed ? Color.danger : Color.primary)
                            others(of: strip)
                        }
                        if case .running(_, let fraction, _) = strip {
                            if let fraction { ProgressView(value: fraction) } else { ProgressView().progressViewStyle(.linear) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                if failed, let id = downloads.resumableAnnounced {
                    Button("loadfailure.retry") { Task { await downloads.resume(id) } }
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.accentText)
                        .frame(minHeight: 44)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.l))
        }
    }

    @ViewBuilder private func text(of strip: DownloadsModel.Strip) -> some View {
        switch strip {
        case .running(let name, _, _): Text("strip.running \(name)")
        case .saved(let name): Text("strip.saved \(name)")
        case .failed(let name): Text("strip.failed \(name)")
        }
    }

    /// The same without the name, for the line under it.
    @ViewBuilder private func status(of strip: DownloadsModel.Strip) -> some View {
        switch strip {
        case .running: Text("strip.status.running")
        case .saved: Text("strip.status.saved")
        case .failed: Text("strip.status.failed")
        }
    }

    /// How many other files are coming in.
    @ViewBuilder private func others(of strip: DownloadsModel.Strip) -> some View {
        if case .running(_, _, let more) = strip, more > 0 { Text(verbatim: "+\(more)").font(.footnote).foregroundStyle(.fieldHint) }
    }
}

/// Every download of the session. A finished file opens in a preview, goes out through the share sheet, or is deleted; where it lives is said at the foot.
struct DownloadsSheet: View {
    let downloads: DownloadsModel
    @State private var preview: URL?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        NavigationStack {
            List {
                // A row of the list and not an overlay: at the largest sizes of text an overlay is drawn across the sentence of the foot.
                if downloads.visibleItems.isEmpty {
                    Text("downloads.empty").foregroundStyle(.secondaryText).frame(maxWidth: .infinity).accessibilityIdentifier("downloads-empty")
                }
                ForEach(downloads.visibleItems) { item in row(item) }
                Section {
                    // The folder is named as the Files app names it: "On My iPhone" or "On My iPad".
                    Text("downloads.where \(UIDevice.current.model)").font(.footnote).foregroundStyle(.secondaryText).accessibilityIdentifier("downloads-where")
                }
            }
            .navigationTitle("downloads.title")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("downloads.close") { downloads.sheetShown = false } }
                ToolbarItem(placement: .cancellationAction) {
                    // An icon, named for VoiceOver: the words cut the title of the sheet.
                    Button { downloads.clearEnded() } label: { IconView(.trash) }
                        .accessibilityLabel(Text("downloads.clear"))
                        .disabled(!downloads.hasEndedVisible)
                }
            }
            .quickLookPreview($preview)
            .adaptiveAlert(Text("downloads.problem.title"),
                           isPresented: Binding(get: { downloads.problem != nil }, set: { if !$0 { downloads.dismissProblem() } }),
                           close: "downloads.close", message: Text(verbatim: downloads.problem ?? ""))
        }
        .presentationDetents([.medium, .large])
    }

    private func row(_ item: DownloadItem) -> some View {
        let file = downloads.fileURL(of: item)
        return VStack(alignment: .leading, spacing: 6) {
            // At the largest sizes the name has a line of its own, whole, and what can be done goes under it.
            let large = typeSize.isAccessibilitySize
            let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: Gap.xs)) : AnyLayout(HStackLayout())
            layout {
                // The name of a file and the host it came from are data, not texts of the interface: never looked up in the catalogue.
                Text(verbatim: downloads.label(of: item)).fontWeight(.medium).lineLimit(large ? nil : 2).truncationMode(.middle)
                if !large { Spacer(minLength: 8) }
                if item.phase == .running {
                    Button("downloads.cancel", role: .cancel) { downloads.cancel(item.id) }.buttonStyle(.borderless)
                } else if item.phase == .failed, item.canResume {
                    Button("downloads.resume") { Task { await downloads.resume(item.id) } }.buttonStyle(.borderless)
                } else if let file {
                    ShareLink(item: file) { Text("downloads.share") }.buttonStyle(.borderless)
                }
            }
            if item.phase == .running {
                if let fraction = item.fraction { ProgressView(value: fraction) } else { ProgressView().progressViewStyle(.linear) }
            }
            status(item).font(.footnote).foregroundStyle(.secondaryText)
            if !item.source.isEmpty { Text("download.from \(HostLines.unbroken(item.source))").font(.footnote).foregroundStyle(.secondaryText) }
        }
        .contentShape(Rectangle())
        .onTapGesture { if let file { preview = file } }
        .swipeActions(edge: .trailing) {
            Button("downloads.delete", role: .destructive) { downloads.deleteFile(item.id) }.tint(Color.deleting)
            Button("downloads.remove") { downloads.remove(item.id) }.tint(Color.neutralAction)
        }
    }

    @ViewBuilder private func status(_ item: DownloadItem) -> some View {
        let received = size(item.receivedBytes)
        let total = size(item.totalBytes)
        switch item.phase {
        case .running:
            if item.totalBytes > 0 {
                Text("download.size.of \(received) \(total)")
            } else if item.receivedBytes > 0 {
                Text("download.size.so-far \(received)")
            } else {
                Text("download.starting")
            }
        case .finished: Text("download.done \(received)")
        case .failed:
            VStack(alignment: .leading, spacing: Gap.hair) {
                Text("download.failed")
                if let failure = item.failure { Text(verbatim: failure) }
            }
        case .cancelled: Text("download.cancelled")
        }
    }

    private func size(_ bytes: Int64) -> String { bytes.formatted(.byteCount(style: .file)) }
}

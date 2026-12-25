import LuciumKit
import SwiftUI
import UIKit

/// "Add a Mac" (docs/synchronisation.md §4.1): the camera reads the QR the Mac shows, or the person types the address and the code under it. Either way the text
/// goes through `SyncPairingCode` (strict, local addresses only) before anything is sent, and the controller does the rest. The pairing waits for the person to say
/// yes on the Mac, and this sheet says so.
struct SyncPairingSheet: View {
    let controller: SyncController
    @Environment(\.dismiss) private var dismiss
    @State private var mode: Mode
    @State private var camera = CameraAccess.current()
    @State private var address = ""
    @State private var code = ""
    @State private var failure: SyncController.PairingFailure?
    /// The code of the last attempt, for « Réessayer ». Nil when what was read or typed was not a code.
    @State private var lastTried: SyncPairingCode?
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase
    @State private var working = false
    @State private var scanGate = SyncScanGate()
    /// The box « Partager aussi les onglets d'Aujourd'hui » (§27.8, [Q9]): unticked every time the sheet opens, and ticked in the settings only once the pairing went through.
    @State private var shareToday = false

    enum Mode: Hashable { case scan, type }

    init(controller: SyncController, initialMode: Mode = .scan) {
        self.controller = controller
        _mode = State(initialValue: initialMode)
    }

    var body: some View {
        NavigationStack {
            Form {
                if case .paired(let macName) = controller.pairingStep {
                    pairedSection(macName)
                } else {
                    pairingSections
                }
            }
            .formColumn()
            .navigationTitle("sync.pairing.title")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !isPaired { ToolbarItem(placement: .cancellationAction) { Button("tabs.cancel") { cancel() } } }
            }
            .task(id: mode) { await openCameraIfNeeded() }
        }
        .interactiveDismissDisabled(working)
        // Back from the settings of iOS: the code the camera still sees is worth another try.
        .onChange(of: scenePhase) { _, phase in if phase == .active, failure == .reach(.localNetworkDenied) { scanGate.forget() } }
        .onDisappear { controller.acknowledgePairing() }
    }

    /// The one « Cancel » of the sheet. While the codes are compared it is also the answer "no": nothing is kept.
    private func cancel() {
        if case .comparing = controller.pairingStep { controller.answerComparison(false) }
        controller.cancelPairing()
        dismiss()
    }

    private var isPaired: Bool {
        if case .paired = controller.pairingStep { return true }
        return false
    }

    /// The Mac is kept: said with its name, until the person closes the sheet.
    private func pairedSection(_ macName: String?) -> some View {
        Section {
            IconView(.check, size: 34)
                .foregroundStyle(Color.success)
                .frame(maxWidth: .infinity)
                .accessibilityHidden(true)
            Group {
                if let macName { Text("sync.pairing.paired \(macName)") } else { Text("sync.pairing.paired.unnamed") }
            }
            .font(.headline)
            .accessibilityAddTraits(.isHeader)
            Text("sync.pairing.paired.syncing")
                .font(.footnote)
                .foregroundStyle(.secondaryText)
            Button("sync.pairing.done") { dismiss() }
                .frame(minHeight: 44)
        }
    }

    @ViewBuilder private var pairingSections: some View {
        Section {
            Picker("sync.pairing.mode", selection: $mode) {
                Text("sync.pairing.mode.scan").tag(Mode.scan)
                Text("sync.pairing.mode.type").tag(Mode.type)
            }
            .pickerStyle(.segmented)
            .disabled(working)
        }
        if case .comparing(let proposal) = controller.pairingStep, working {
            compareSection(proposal)
        } else if working {
            Section {
                HStack(spacing: Gap.m) {
                    ProgressView()
                    Text(controller.pairingStep == .waitingForMac ? "sync.pairing.waiting" : "sync.pairing.connecting")
                }
                .accessibilityElement(children: .combine)
                Button("sync.pairing.cancel", role: .cancel) { controller.cancelPairing() }
                    .frame(minHeight: 44)
            }
        } else if mode == .scan {
            scanSection
        } else {
            typeSection
        }
        if let failure, let message = SyncTexts.pairing(failure), !working {
            Section {
                Text(message).foregroundStyle(Color.danger).accessibilityAddTraits(.isStaticText)
                recoveryButton(failure)
            }
        }
        if !working { shareTodaySection }
        Section { Text("sync.pairing.footer").font(.footnote).foregroundStyle(.secondaryText) }
    }

    // MARK: « Partager aussi les onglets d'Aujourd'hui » (§27.8, [Q9])

    /// Offered once, here, unticked: the person says yes or no while they pair, instead of finding the category afterwards. Greyed while « Espaces et dossiers » is unticked.
    @ViewBuilder private var shareTodaySection: some View {
        let possible = controller.isOn(.structure)
        Section {
            Toggle(isOn: Binding(get: { shareToday && possible }, set: { shareToday = $0 })) {
                VStack(alignment: .leading, spacing: Gap.hair) {
                    Text("sync.pairing.share-today")
                    Text(possible ? "sync.pairing.share-today.hint" : "sync.category.today-tabs.needs").font(.footnote).foregroundStyle(.secondaryText)
                }
            }
            .disabled(!possible)
            .frame(minHeight: 44)
        }
    }

    // MARK: The code to compare (§4.6)

    /// « Appairer avec « Mac » ? Code : XXXXXX »: shown once the Mac has proved it holds the secret and before anything is kept. A Mac whose code is not the one on the
    /// real Mac's sheet is not the person's Mac (a QR from a poster, a message): « Annuler », in the bar, keeps nothing.
    @ViewBuilder private func compareSection(_ proposal: SyncPairingProposal) -> some View {
        Section {
            Text("sync.pairing.compare.title \(proposal.macName)")
                .font(.headline)
            VStack(alignment: .leading, spacing: Gap.xs) {
                Text("sync.pairing.compare.code")
                    .font(.footnote)
                    .foregroundStyle(.secondaryText)
                Text(verbatim: SyncPairingCompare.display(proposal.code))
                    .font(.system(.largeTitle, design: .monospaced).weight(.semibold))
                    .textSelection(.enabled)
                    // Read letter by letter, never as a word.
                    .accessibilityLabel(Text(proposal.code.map(String.init).joined(separator: " ")))
            }
            .accessibilityElement(children: .combine)
            Text("sync.pairing.compare.hint").font(.footnote).foregroundStyle(.secondaryText)
            Button { controller.answerComparison(true) } label: {
                Text("sync.pairing.compare.accept").foregroundStyle(.onAccent).frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AccentFill())
        }
    }

    // MARK: The way out of a failure

    @ViewBuilder private func recoveryButton(_ failure: SyncController.PairingFailure) -> some View {
        // With no code to try again (what was read was not one), the way out is another code.
        switch lastTried == nil ? .newCode : failure.recovery {
        case .retry:
            Button("sync.pairing.action.retry") { if let lastTried { start(lastTried) } }
                .frame(minHeight: 44)
        case .newCode:
            // The gate keeps the old code: the camera reads the next one the Mac shows, not this one again.
            Button("sync.pairing.action.new-code") { self.failure = nil; mode = .scan }
                .frame(minHeight: 44)
        case .restart:
            // Same way back to the reading as a new code, under the words of the board.
            Button("sync.pairing.action.restart") { self.failure = nil; mode = .scan }
                .frame(minHeight: 44)
        case .openSettings:
            openSettingsButton
        case nil:
            EmptyView()
        }
    }

    private var openSettingsButton: some View {
        Button("sync.pairing.action.open-settings") { if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) } }
            .frame(minHeight: 44)
    }

    // MARK: The camera

    @ViewBuilder private var scanSection: some View {
        switch camera {
        case .allowed:
            Section {
                QRScannerView { text in scanned(text) }
                    .frame(height: 300)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.l))
                    .accessibilityLabel(Text("sync.pairing.camera.label"))
            } footer: {
                Text("sync.pairing.scan.hint").foregroundStyle(.secondaryText)
            }
        case .undetermined:
            Section { Text("sync.pairing.camera.asking") }
        case .denied:
            Section {
                Text("sync.pairing.camera.denied")
                Button("sync.pairing.type.instead") { mode = .type }.frame(minHeight: 44)
                openSettingsButton
            }
        case .unavailable:
            Section {
                Text("sync.pairing.camera.unavailable")
                Button("sync.pairing.type.instead") { mode = .type }.frame(minHeight: 44)
            }
        }
    }

    private func openCameraIfNeeded() async {
        guard mode == .scan, camera == .undetermined else { return }
        camera = await CameraAccess.request()
    }

    /// A QR was seen. The same text is not tried twice in a row (`SyncScanGate`); a text that is not a pairing code is said, once.
    private func scanned(_ text: String) {
        guard !working, scanGate.accepts(text) else { return }
        switch SyncPairingCode.parse(qr: text) {
        case .success(let parsed): start(parsed)
        case .failure(let refused): reject(refused.code)
        }
    }

    // MARK: The typed code

    @ViewBuilder private var typeSection: some View {
        Section {
            TextField("sync.pairing.address.placeholder", text: $address, prompt: Text("sync.pairing.address.placeholder").foregroundStyle(.secondaryText))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .keyboardType(.URL)
                .textContentType(.none)
                .frame(minHeight: 44)
            TextField("sync.pairing.code.placeholder", text: $code, prompt: Text("sync.pairing.code.placeholder").foregroundStyle(.secondaryText))
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .textContentType(.none)
                .frame(minHeight: 44)
            Button { submitTyped() } label: {
                // Dimmed, the system draws a grey fill: the ink of the accent would be lost on it.
                Text("sync.pairing.go")
                    .foregroundStyle(address.isEmpty || code.isEmpty ? AnyShapeStyle(.tintedSecondaryText) : AnyShapeStyle(.onAccent))
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AccentFill())
            .disabled(address.isEmpty || code.isEmpty)
        } footer: {
            Text("sync.pairing.type.hint").foregroundStyle(.secondaryText)
        }
    }

    private func submitTyped() {
        guard let parts = SyncPairingCode.parse(address: address) else {
            reject(.invalidCode)
            return
        }
        switch SyncPairingCode.parse(typedCode: code, host: parts.host, port: parts.port) {
        case .success(let parsed): start(parsed)
        case .failure(let refused): reject(refused.code)
        }
    }

    /// What was read or typed is not a code: nothing was sent, there is nothing to try again.
    private func reject(_ code: SyncErrorCode) {
        lastTried = nil
        failure = .code(code)
    }

    // MARK: Pairing

    private func start(_ parsed: SyncPairingCode) {
        failure = nil
        lastTried = parsed
        working = true
        Task {
            let result = await controller.pair(with: parsed, shareToday: shareToday && controller.isOn(.structure))
            working = false
            switch result {
            case .success: break  // The controller moved to the success step: the sheet shows it.
            case .failure(let why):
                // The gate keeps the code: the camera still sees it, and it is not tried again by itself.
                failure = why
            }
        }
    }
}

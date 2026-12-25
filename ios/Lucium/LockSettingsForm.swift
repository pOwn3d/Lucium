import LuciumKit
import SwiftUI

/// Where the person chooses what is locked: the application, and each space. Every change asks the owner first (a thief of the open phone cannot
/// turn a lock off), and a toggle follows the controller, not the finger: a refused change leaves it where it was. A page of the settings screen: it
/// is pushed on its navigation stack.
struct LockSettingsForm: View {
    @Bindable var lock: LockController
    let spaces: [Space]

    var body: some View {
        Form {
            Section {
                Toggle("lock.settings.app", isOn: appBinding)
                    .disabled(!lock.offersSwitch(isOn: lock.lockApp))
            } footer: {
                Text("lock.settings.app.footer").foregroundStyle(.secondaryText)
            }
            Section {
                ForEach(spaces) { space in
                    Toggle(isOn: spaceBinding(space)) { Text(verbatim: "\(space.emoji) \(space.name)") }
                        .disabled(!lock.offersSwitch(isOn: lock.isGuarded(space.id)))
                }
            } header: {
                Text("lock.settings.spaces.header").foregroundStyle(.secondaryText)
            } footer: {
                Text("lock.settings.spaces.footer").foregroundStyle(.secondaryText)
            }
            if let notice = lock.settingsNotice {
                Section { Text(notice.text) }
            }
            Section { Text("lock.settings.limits").font(.footnote).foregroundStyle(.secondaryText) }
        }
        .navigationTitle("lock.settings.title")
        .navigationBarTitleDisplayMode(.inline)
        .disabled(lock.isAuthenticating)
    }

    private var appBinding: Binding<Bool> {
        Binding(get: { lock.lockApp }, set: { on in Task { await lock.setLockApp(on) } })
    }

    private func spaceBinding(_ space: Space) -> Binding<Bool> {
        Binding(get: { lock.isGuarded(space.id) }, set: { on in Task { await lock.setSpace(space.id, guarded: on) } })
    }
}

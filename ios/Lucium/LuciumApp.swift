import AVFoundation
import SwiftUI

@main
struct LuciumApp: App {
    /// The state file is read once, here: what it cannot read is put aside and told to the person (`BrowserScreen`).
    @State private var model = BrowserModel.launchWithLock()

    init() {
        // A sound or a video of a page goes on when the screen locks or another application comes (`UIBackgroundModes` audio). Only the category is
        // chosen: the audio session is not activated, so nothing is interrupted until a page plays.
        do { try AVAudioSession.sharedInstance().setCategory(.playback) } catch { print("[audio] the playback category was refused: \(error)") }
    }

    var body: some Scene {
        WindowGroup {
            BrowserScreen(model: model)
                // A link from another application (the default-browser requirement, docs/ios.md §9.4): cold start and running application alike.
                .onOpenURL { model.receive($0) }
        }
        // The hardware keyboard of an iPad: the Mac's shortcuts (docs/ios.md §3.5).
        .commands { KeyboardCommands(model: model) }
    }
}

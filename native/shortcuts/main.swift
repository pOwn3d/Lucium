// The actions Lucium offers in the Shortcuts app of macOS (App Intents): open an address, new tab, read the open tabs. An ExtensionKit
// extension in Contents/Extensions/, sandboxed with no other entitlement: it has no network, no file of Lucium and no state of its own.
//
// It does nothing itself. Each action hands Lucium a request by address (`lucium://shortcut?reply=…&action=…`, src/shared/shortcuts.ts),
// which only the application decides on (setting, lock, confirmation), and reads the answer on a pasteboard named after a random number.

import AppIntents
import AppKit
import ExtensionFoundation

@main
struct LuciumShortcutsExtension: AppIntentsExtension {}

/// The same name on both sides (src/shared/shortcuts.ts, `shortcutReplyName`; reply.m).
let replyPrefix = "app.lucium.browser.shortcuts."
/// Longer than the confirmation box of Lucium stays (`SHORTCUT_CONFIRM_MS`), and within what Shortcuts gives an action.
let replyWait: TimeInterval = 28

struct OpenTab: Decodable {
  let title: String
  let url: String
}

struct Reply: Decodable {
  let ok: Bool
  let reason: String?
  let tabs: [OpenTab]?
}

enum ShortcutFailure: Error, CustomLocalizedStringResourceConvertible {
  case disabled, locked, invalid, declined, busy, noAnswer

  var localizedStringResource: LocalizedStringResource {
    switch self {
    case .disabled: return "error.disabled"
    case .locked: return "error.locked"
    case .invalid: return "error.invalid"
    case .declined: return "error.declined"
    case .busy: return "error.busy"
    case .noAnswer: return "error.noAnswer"
    }
  }
}

/// Everything but the unreserved characters is escaped: a `+` left as it is would be read as a space.
func escaped(_ value: String) -> String {
  let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
  return value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? ""
}

/// The application that carries this extension (<App>.app/Contents/Extensions/<this>.appex).
func carrierApplication() -> URL {
  Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
}

func ask(_ action: String, address: String? = nil) async throws -> Reply {
  let id = UUID().uuidString.lowercased()
  let board = NSPasteboard(name: NSPasteboard.Name(replyPrefix + id))
  board.clearContents()
  // What was answered is not left in the pasteboard server.
  defer { board.releaseGlobally() }

  var request = "lucium://shortcut?reply=\(id)&action=\(action)"
  if let address { request += "&url=\(escaped(address))" }
  guard let link = URL(string: request) else { throw ShortcutFailure.invalid }
  // To the application that carries the extension, and no other one that would claim the scheme.
  _ = try await NSWorkspace.shared.open([link], withApplicationAt: carrierApplication(), configuration: NSWorkspace.OpenConfiguration())

  let deadline = Date().addingTimeInterval(replyWait)
  while Date() < deadline {
    if let text = board.string(forType: .string) {
      let reply = try JSONDecoder().decode(Reply.self, from: Data(text.utf8))
      if reply.ok { return reply }
      switch reply.reason {
      case "disabled": throw ShortcutFailure.disabled
      case "locked": throw ShortcutFailure.locked
      case "declined": throw ShortcutFailure.declined
      case "busy": throw ShortcutFailure.busy
      default: throw ShortcutFailure.invalid
      }
    }
    try await Task.sleep(nanoseconds: 200_000_000)
  }
  throw ShortcutFailure.noAnswer
}

struct OpenAddressIntent: AppIntent {
  static var title: LocalizedStringResource = "open.title"
  static var description = IntentDescription("open.description")

  @Parameter(title: "open.address")
  var address: URL

  static var parameterSummary: some ParameterSummary {
    Summary("open.summary \(\.$address)")
  }

  func perform() async throws -> some IntentResult {
    _ = try await ask("open", address: address.absoluteString)
    return .result()
  }
}

struct NewTabIntent: AppIntent {
  static var title: LocalizedStringResource = "newTab.title"
  static var description = IntentDescription("newTab.description")

  func perform() async throws -> some IntentResult {
    _ = try await ask("new-tab")
    return .result()
  }
}

struct OpenTabResult: TransientAppEntity {
  static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "tab.type")

  @Property(title: "tab.name")
  var name: String

  @Property(title: "tab.address")
  var address: URL?

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(address?.absoluteString ?? "")")
  }
}

struct ReadTabsIntent: AppIntent {
  static var title: LocalizedStringResource = "read.title"
  static var description = IntentDescription("read.description")
  /// Not from a locked screen.
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication

  func perform() async throws -> some IntentResult & ReturnsValue<[OpenTabResult]> {
    let reply = try await ask("tabs")
    let tabs = (reply.tabs ?? []).map { tab -> OpenTabResult in
      let result = OpenTabResult()
      result.name = tab.title
      result.address = URL(string: tab.url)
      return result
    }
    return .result(value: tabs)
  }
}

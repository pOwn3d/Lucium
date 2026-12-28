import Foundation
import Testing
@testable import LuciumKit

/// The privacy rules of the iOS application: the pure ones, and the lines of the application that apply them (read as text, since the application
/// itself is not built by `swift test`).
struct IOSPrivacyTests {
    private let app = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appending(path: "Lucium")

    private func source(_ name: String) throws -> String { try String(contentsOf: app.appending(path: name), encoding: .utf8) }

    @Test func aViewLoadsNoLinkPreview() throws {
        #expect(try source("TabSleep.swift").contains("view.allowsLinkPreview = false"))
    }

    @Test func aResolvedNameMustLeadIntoTheLocalNetwork() throws {
        #expect(SyncAddress.isLocalEndpoint("192.168.1.4"))
        #expect(SyncAddress.isLocalEndpoint("fe80::1%en0"))
        #expect(!SyncAddress.isLocalEndpoint("93.184.216.34"))
        #expect(!SyncAddress.isLocalEndpoint("2606:2800:220:1::1"))
        #expect(!SyncAddress.isLocalEndpoint("mac.local"))
        #expect(try source("SyncNetwork.swift").contains("!SyncAddress.isLocalEndpoint(reached)"))
    }

    @Test func whatIsCopiedOrSharedGoesThroughTheSetting() throws {
        #expect(try source("PageActions.swift").contains("privacySettings.copiedAddress($0.absoluteString)"))
        #expect(try source("PageActions.swift").contains("if let url = model.sharedURL {"))
        #expect(try source("PadPopovers.swift").contains("if let url = model.sharedURL"))
        #expect(try source("BottomBar.swift").contains("model.copyToPasteboard(model.privacySettings.copiedAddress(model.addressText))"))
        #expect(try !source("PadPopovers.swift").contains("UIPasteboard"))
    }

    @Test func aPrivateAddressStaysOnThisDevice() throws {
        #expect(try source("PageActions.swift").contains("activeTab?.isPrivate == true ? [.localOnly: true] : [:]"))
        #expect(try !source("BottomBar.swift").contains("UIPasteboard"))
    }

    @Test func theLogNamesNothingOfAPrivateTab() throws {
        #expect(PrivateLog.named("secret.example", isPrivate: true) == "(private tab)")
        #expect(PrivateLog.named("open.example", isPrivate: false) == "open.example")
        let navigation = try source("PrivacyNavigation.swift")
        for line in navigation.split(separator: "\n") where line.contains("print(\"[privacy]") {
            #expect(!line.contains("\\(address)") && !line.contains("\\(host)") && !line.contains("\\(AddressResolver"), "\(line)")
        }
        #expect(navigation.contains("?.isPrivate ?? true"))
    }

    @Test func theAppSwitcherShowsNoPrivateTitle() throws {
        #expect(AppSwitcherCover.hidesPrivate(activeIsPrivate: true, anyPrivate: true, listShown: false))
        #expect(AppSwitcherCover.hidesPrivate(activeIsPrivate: false, anyPrivate: true, listShown: true))
        #expect(!AppSwitcherCover.hidesPrivate(activeIsPrivate: false, anyPrivate: true, listShown: false))
        #expect(!AppSwitcherCover.hidesPrivate(activeIsPrivate: false, anyPrivate: false, listShown: true))
        #expect(try source("BrowserModel+Lock.swift").contains("AppSwitcherCover.hidesPrivate("))
    }

    @Test func aSessionEndsWithTheScreen() throws {
        let controller = try source("SyncController.swift")
        let leaving = try #require(controller.range(of: "func leftScreen() {"))
        let next = try #require(controller.range(of: "private func runSession()"))
        #expect(controller[leaving.upperBound..<next.lowerBound].contains("sessionTask?.cancel()"))
    }
}

import Foundation
import Testing
@testable import LuciumKit

/// The channel remembers which kinds of message came, not each message (second pass of the security review of the synchronisation): a Mac that sends lists of open tabs by the hundred
/// thousand, each a small frame, made every one of them search the whole list of the ones before it, which kept the phone busy until the session was cut at ten minutes.
@Suite("Synchronisation: the channel and what it remembers of a session")
struct SyncChannelHistoryTests {
    /// No bound in seconds: a slow machine and a quadratic reading cannot be told apart by one. A channel that has read thirty thousand messages is compared with a new one,
    /// turn by turn in the same run, so that both meet the same load.
    @Test func aMessageCostsNoMoreAfterThirtyThousandOfThem() async throws {
        let long = try await ReadChannel.afterHello(), fresh = try await ReadChannel.afterHello()
        for _ in 0..<150 { _ = try await long.timeToRead(200) }
        var early = [Duration](), late = [Duration]()
        for _ in 0..<10 {
            early.append(try await fresh.timeToRead(200))
            late.append(try await long.timeToRead(200))
        }
        // The fastest block of each side, which leaves out the pauses of the machine. One search of every earlier message, per message, makes the ratio more than ten.
        let first = try #require(early.min()), last = try #require(late.min())
        #expect(last < first * 3, "200 messages took \(first) on a new channel and \(last) after 30 000")
    }

    /// A channel in a session, with the Mac that writes to it.
    private struct ReadChannel {
        let channel: SyncChannel
        let mac: SyncFakeMac

        static func afterHello() async throws -> ReadChannel {
            let ends = syncLoopback()
            let read = ReadChannel(channel: SyncChannel(transport: ends.phone, phase: .session, log: { _ in }), mac: SyncFakeMac(ends.mac))
            try await read.mac.write("hello", ["device": ["id": "mac-1", "name": "Mac", "platform": "mac"], "nonce": SyncEncoding.base64url(Data(repeating: 3, count: 16)), "categories": [String](),
                                               "baseHash": NSNull(), "stateVersion": 1, "appVersion": "1", "now": 1])
            guard case .hello = try await read.channel.receive(timeout: .seconds(2)) else { throw SyncFailure(.badMessage, "no hello") }
            return read
        }

        /// Writes `count` small messages, then reads them: only the reading is timed. A block at a time, so that the queue of the loopback stays short (taking from the
        /// front of a long one costs more the longer it is).
        func timeToRead(_ count: Int) async throws -> Duration {
            for _ in 0..<count { try await mac.write("open-tabs", ["items": [Any]()]) }
            return try await ContinuousClock().measure {
                for _ in 0..<count { _ = try await channel.receive(timeout: .seconds(2)) }
            }
        }
    }

    @Test func theRulesOfOrderStillHoldWhenAKindCameManyTimes() async throws {
        #expect(SyncTransitions.allows("snapshot.end", after: ["hello", "snapshot.part"], receiver: .ios, phase: .session))
        #expect(!SyncTransitions.allows("snapshot.part", after: ["hello", "snapshot.part", "snapshot.end"], receiver: .ios, phase: .session))
        #expect(!SyncTransitions.allows("hello", after: ["hello"], receiver: .ios, phase: .session))
    }
}

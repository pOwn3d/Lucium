import Foundation

/// Which of the records of a web data store belong to a site, for "Clear this site's data". WebKit names a record by a display name. It is
/// assumed to be the registrable domain of the site that stored the data ("example.com" for "mail.example.com") and the host itself for an address
/// or `localhost` (only the second was seen, on a simulator: docs/ios.md, section 5.2), so the rule below is written for both namings: the data of
/// a page on `shop.example.com` is the record "shop.example.com" or a parent of it ("example.com", every subdomain of it), and the data of a site
/// chosen as "example.com" includes a record named for one of its subdomains.
public enum SiteData {
    /// The host of an address the application loads, lower case, only for a page of the web (`http`, `https`); `nil` for anything else.
    public static func host(of address: String) -> String? {
        guard let url = URL(string: address), let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https", let host = url.host(percentEncoded: false) else { return nil }
        let normal = normalize(host)
        return normal.isEmpty ? nil : normal
    }

    /// Whether the record `name` holds data of the site `host`.
    public static func recordMatches(_ name: String, host: String) -> Bool {
        let record = normalize(name), site = normalize(host)
        guard !record.isEmpty, !site.isEmpty else { return false }
        return record == site || site.hasSuffix("." + record) || record.hasSuffix("." + site)
    }

    /// How long the store is watched after an erasure, one look after each wait: at once, then at growing intervals, two seconds in all.
    public static let quietWaits: [Duration] = [.zero, .milliseconds(250), .milliseconds(500), .milliseconds(1250)]

    /// Erases every record `find` names, then keeps looking. WebKit writes the disk cache in the background and names an entry only once it is written:
    /// a look made right after the removal saw nothing and the entry was there a moment later (seen on CI). So the store is looked at again after each
    /// of `waits`, even when it looks empty, and what has turned up is removed; a site that keeps writing is removed once per wait, then once more.
    /// Answers how many records the first look that saw any found: what the person had, not what WebKit wrote back.
    @MainActor
    public static func eraseUntilGone<Record>(
        waits: [Duration] = quietWaits,
        pause: @MainActor (Duration) async -> Void = SiteData.sleep,
        find: @MainActor () async -> [Record],
        remove: @MainActor ([Record]) async -> Void
    ) async -> Int {
        var left = await find()
        var found = left.count
        for wait in waits {
            if !left.isEmpty { await remove(left) }
            await pause(wait)
            left = await find()
            if found == 0 { found = left.count }
        }
        if !left.isEmpty { await remove(left) }
        return found
    }

    /// The wait between two looks. The sleep only throws on cancellation: the looks that are left then follow at once, and still remove what they see.
    @MainActor
    public static func sleep(_ wait: Duration) async {
        _ = try? await Task.sleep(for: wait)
    }

    /// Lower case, without the trailing dot of a fully qualified name.
    private static func normalize(_ host: String) -> String {
        var text = host.lowercased()
        while text.hasSuffix(".") { text.removeLast() }
        return text
    }
}

import Foundation

/// The switches of this phone that the Mac has no twin of, so they stay out of the state file the synchronisation carries. Each one lets something leave the
/// application or the phone: all are off until the person turns them on, but the warning against fraudulent sites, on by decision of the project lead
/// (28 December 2026, `AGENTS.md` section 5).
public struct DeviceSwitches: Codable, Equatable, Sendable {
    /// WebKit's warning against fraudulent sites: the system asks a list provider about the sites visited.
    public var warnFraudulentSites: Bool
    /// Sites may ask where the phone is (WebKit then asks the person, site by site).
    public var allowLocation: Bool
    /// A link followed in a page may open the application that owns its site (universal links). Never from a private tab.
    public var openLinksInApps: Bool

    public init(warnFraudulentSites: Bool = true, allowLocation: Bool = false, openLinksInApps: Bool = false) {
        self.warnFraudulentSites = warnFraudulentSites
        self.allowLocation = allowLocation
        self.openLinksInApps = openLinksInApps
    }

    /// A key a file does not hold reads as its default.
    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        warnFraudulentSites = try values.decodeIfPresent(Bool.self, forKey: .warnFraudulentSites) ?? true
        allowLocation = try values.decodeIfPresent(Bool.self, forKey: .allowLocation) ?? false
        openLinksInApps = try values.decodeIfPresent(Bool.self, forKey: .openLinksInApps) ?? false
    }

    /// The switches of the file; the defaults when there is none, or when it cannot be read (logged).
    public static func load(from url: URL) -> DeviceSwitches {
        guard FileManager.default.fileExists(atPath: url.path) else { return DeviceSwitches() }
        do {
            return try JSONDecoder().decode(DeviceSwitches.self, from: Data(contentsOf: url))
        } catch {
            print("[settings] the switches of this device cannot be read, the defaults stand: \(error)")
            return DeviceSwitches()
        }
    }

    public func save(to url: URL) throws {
        try JSONEncoder().encode(self).write(to: url, options: .atomic)
    }
}

/// What a page is given while the location switch is off: it is answered "denied" (code 1 of the Geolocation API), and the system is never asked.
public enum LocationRefusal {
    public static let script = """
    (function () {
      try {
        var refuse = function (success, failure) {
          if (failure) { setTimeout(function () { failure({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); }, 0); }
          return 0;
        };
        Object.defineProperty(Geolocation.prototype, 'getCurrentPosition', { value: refuse, configurable: false, writable: false });
        Object.defineProperty(Geolocation.prototype, 'watchPosition', { value: refuse, configurable: false, writable: false });
      } catch (e) {}
    })();
    """
}

/// Whether a followed link must stay in the browser although another application claims its site. iOS opens such an application for a link activated in
/// a page; an address the application loads itself stays in the page, so a link that must stay is cancelled and loaded.
public enum UniversalLinkRule {
    public static func staysInBrowser(target: URL, current: URL?, linkActivated: Bool, method: String, isPrivate: Bool, openLinksInApps: Bool) -> Bool {
        guard linkActivated, method == "GET", let scheme = target.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return false }
        if openLinksInApps && !isPrivate { return false }
        // A link within one site never opens an application: loading it again would only lose the person's gesture.
        return target.host?.lowercased() != current?.host?.lowercased()
    }
}

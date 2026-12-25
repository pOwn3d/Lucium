import Foundation

/// Spaces and profiles in the state. Pure, so that `swift test` proves them on the Mac. The shape is the Mac's: a space has an `id`, a `name`, an
/// `emoji`, a `theme` and a `profileId`; the name of a profile lives in `settings.profileNames`, which the iPhone does not type and keeps in
/// `rest` like the rest of the settings.
///
/// A profile is a name for a set of cookies and site data. It exists while a space uses it, or while it has a name of its own: deleting the last
/// space of a profile never deletes the profile (and never its cookies), the way the Mac keeps a profile that no space uses until the person
/// removes it. Removing a profile is its own step (`removeProfile`), and the application then erases its data.
extension BrowserState {
    /// The profile the Mac gives a space nobody named a profile for.
    public static let defaultProfileId = "default"
    /// What a person may type as the name of a space or of a profile. The Mac keeps names up to 200 and 40 characters; a phone's sheet is narrower.
    public static let spaceNameMax = 40
    public static let profileNameMax = 40
    /// The profile of the Mac's private window: a profile made here may not take it (`newProfileId` skips it).
    public static let reservedProfileId = "private"

    public enum SpaceError: Error, Equatable, Sendable {
        case emptyName
        case notOneEmoji
        case unknownSpace
        case lastSpace
        case idTaken
        case unknownProfile
        case profileNameTaken
        case profileInUse
        case lockedSpace
    }

    // MARK: Checks

    /// `PROFILE_ID` of `src/shared/profiles.ts`: 1 to 32 letters, digits, `_` or `-`. A profile id names a storage folder: nothing else goes in.
    public static func isProfileId(_ id: String) -> Bool {
        guard id != "__proto__", (1...32).contains(id.utf8.count) else { return false }
        return id.utf8.allSatisfy { ($0 >= 0x30 && $0 <= 0x39) || ($0 >= 0x41 && $0 <= 0x5A) || ($0 >= 0x61 && $0 <= 0x7A) || $0 == 0x5F || $0 == 0x2D }
    }

    /// What a person typed as a name: trimmed, without control characters, cut to `max`, and `nil` when nothing is left.
    public static func cleanName(_ raw: String, max: Int) -> String? {
        let printable = String(String.UnicodeScalarView(raw.unicodeScalars.filter { $0.properties.generalCategory != .control }))
        let cut = String(printable.trimmingCharacters(in: .whitespacesAndNewlines).prefix(max)).trimmingCharacters(in: .whitespacesAndNewlines)
        return cut.isEmpty ? nil : cut
    }

    /// Whether the form of a space may be saved: its name, and the name of the profile made with it (nil when an existing one is chosen), must say something.
    public static func canSaveSpace(name: String, newProfileName: String?) -> Bool {
        guard cleanName(name, max: spaceNameMax) != nil else { return false }
        return newProfileName.map { cleanName($0, max: profileNameMax) != nil } ?? true
    }

    /// A space is worn by one emoji (a flag, a keycap, a sequence joined by zero-width joiners are one character): a line of text does not fit
    /// the box drawn for one glyph.
    public static func isOneEmoji(_ text: String) -> Bool {
        guard text.count == 1 else { return false }
        let scalars = text.unicodeScalars
        return scalars.contains { $0.properties.isEmojiPresentation } || scalars.contains { $0.properties.isEmoji && $0.value > 0x7F } || scalars.last?.value == 0x20E3
    }

    /// A storage-safe id for a new profile named by the person (`newProfileId` of the Mac): "Travail & Co" gives "travail-co", then "travail-co-2".
    public static func newProfileId(from name: String, existing: [String]) -> String {
        let folded = String(String.UnicodeScalarView(name.decomposedStringWithCanonicalMapping.unicodeScalars.filter { !(0x300...0x36F).contains($0.value) })).lowercased()
        var base = ""
        var pendingDash = false
        for scalar in folded.unicodeScalars {
            if (scalar.value >= 0x61 && scalar.value <= 0x7A) || (scalar.value >= 0x30 && scalar.value <= 0x39) {
                if pendingDash && !base.isEmpty { base += "-" }
                pendingDash = false
                base.unicodeScalars.append(scalar)
            } else {
                pendingDash = true
            }
        }
        base = String(base.prefix(28))  // cut after the dashes are tidied, as the Mac does
        if base.isEmpty { base = "profil" }
        let taken = Set(existing + [reservedProfileId])
        var id = base
        var counter = 2
        while taken.contains(id) {
            id = "\(base)-\(counter)"
            counter += 1
        }
        return id
    }

    // MARK: Profiles

    /// The names people gave profiles (`settings.profileNames` on the Mac).
    public var profileNames: [String: String] {
        guard case .object(let settings)? = rest["settings"], case .object(let names)? = settings["profileNames"] else { return [:] }
        return names.compactMapValues { if case .string(let name) = $0 { name } else { nil } }
    }

    /// The profiles that exist: those the spaces use, in the order of the spaces, then the ones that only have a name (kept while no space uses them).
    public var profileIds: [String] {
        var seen = Set<String>()
        var ids: [String] = []
        for id in spaces.map(\.profileId) + profileNames.keys.sorted() where seen.insert(id).inserted { ids.append(id) }
        return ids
    }

    public func spaces(of profileId: String) -> [Space] { spaces.filter { $0.profileId == profileId } }

    public func isProfileInUse(_ profileId: String) -> Bool { spaces.contains { $0.profileId == profileId } }

    /// Gives a profile a name, or takes it back (`nil`). Written where the Mac reads it, and nothing else of the settings is touched, with one
    /// exception: a state with no `settings` at all is a new profile for the privacy rules (`PrivacySettings`), and a `settings` that only names
    /// a profile would make it an earlier one (HTTPS first, the signal and the tracking parameters all read as off), so the five keys a new
    /// profile of the Mac starts with are written first.
    public mutating func setProfileName(_ name: String?, for profileId: String) {
        guard Self.isProfileId(profileId) else { return }
        if rest["settings"] == nil {
            guard name != nil else { return }  // nothing to take back from settings that do not exist
            PrivacySettings.newProfile.write(into: &self)
        }
        var settings: [String: JSONValue] = [:]
        if case .object(let current)? = rest["settings"] { settings = current }
        var names: [String: JSONValue] = [:]
        if case .object(let current)? = settings["profileNames"] { names = current }
        names[profileId] = name.map(JSONValue.string)
        settings["profileNames"] = .object(names)
        rest["settings"] = .object(settings)
    }

    /// A new profile with a name and no space yet. Answers its id. Two profiles may not have the same name (the Mac says so too).
    @discardableResult
    public mutating func addProfile(named name: String) throws(SpaceError) -> String {
        guard let label = Self.cleanName(name, max: Self.profileNameMax) else { throw SpaceError.emptyName }
        guard !isProfileNameTaken(label) else {
            throw SpaceError.profileNameTaken
        }
        let id = Self.newProfileId(from: label, existing: profileIds)
        setProfileName(label, for: id)
        return id
    }

    private func isProfileNameTaken(_ label: String) -> Bool {
        profileNames.values.contains { $0.compare(label, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }
    }

    /// The name itself, or the name with the first number that no profile has: two lines of the list never read the same.
    private func freeProfileName(_ name: String) -> String {
        var candidate = name
        var number = 1
        while isProfileNameTaken(candidate) {
            number += 1
            let suffix = " \(number)"
            candidate = String(name.prefix(Self.profileNameMax - suffix.count)).trimmingCharacters(in: .whitespaces) + suffix
        }
        return candidate
    }

    /// Forgets a profile that no space uses. Its data is the application's to erase; this only takes it out of the state.
    public mutating func removeProfile(_ profileId: String) throws(SpaceError) {
        guard profileIds.contains(profileId) else { throw SpaceError.unknownProfile }
        guard !isProfileInUse(profileId) else { throw SpaceError.profileInUse }
        setProfileName(nil, for: profileId)
    }

    // MARK: Spaces

    /// Adds a space that uses a profile which exists (a new profile is made first, with `addProfile`), and gives it a theme from a hue, or a ready theme
    /// when one is given (it wins over the hue).
    @discardableResult
    public mutating func addSpace(id: String, name: String, emoji: String, profileId: String, hue: Double, ready: ReadyTheme? = nil) throws(SpaceError) -> Space {
        guard let label = Self.cleanName(name, max: Self.spaceNameMax) else { throw SpaceError.emptyName }
        guard Self.isOneEmoji(emoji) else { throw SpaceError.notOneEmoji }
        guard profileIds.contains(profileId) else { throw SpaceError.unknownProfile }
        guard !spaces.contains(where: { $0.id == id }) else { throw SpaceError.idTaken }
        let space = Space(id: id, name: label, emoji: emoji, profileId: profileId, rest: ["theme": ready?.theme ?? SpaceTheme.make(hue: hue)])
        spaces.append(space)
        activeTabBySpace[id] = .some(nil)
        return space
    }

    /// Changes what a person can change of a space: its name, its emoji, its colour. A colour picked here makes a new two-colour theme (the Mac's
    /// `themeFromHue`), and a ready theme picked here is written as the Mac writes it (it wins over a hue); left alone, the theme the Mac made stays as
    /// it is. The profile has its own step (`changeProfile`): its tabs have to change data store.
    public mutating func updateSpace(_ id: String, name: String? = nil, emoji: String? = nil, hue: Double? = nil, ready: ReadyTheme? = nil) throws(SpaceError) {
        guard let index = spaces.firstIndex(where: { $0.id == id }) else { throw SpaceError.unknownSpace }
        var space = spaces[index]
        if let name {
            guard let label = Self.cleanName(name, max: Self.spaceNameMax) else { throw SpaceError.emptyName }
            space.name = label
        }
        if let emoji {
            guard Self.isOneEmoji(emoji) else { throw SpaceError.notOneEmoji }
            if emoji != space.emoji {
                space.emoji = emoji
                // A space the Mac dresses with letters or a picture would keep showing them: the emoji just chosen has to be the one that shows.
                if space.rest["iconKind"] != nil { space.rest["iconKind"] = .string("emoji") }
            }
        }
        if let ready { space.rest["theme"] = ready.theme } else if let hue { space.rest["theme"] = SpaceTheme.make(hue: hue) }
        spaces[index] = space
    }

    /// Gives a space another profile. Answers the tabs the application has to put to sleep: a web view keeps the data store it was made with, so
    /// only a tab that wakes again uses the new one. Private tabs have no profile and are not among them. The profile that is left keeps its data,
    /// and a name when nothing else would list it, so that the person can come back to it. A locked space keeps its profile.
    @discardableResult
    public mutating func changeProfile(of id: String, to profileId: String, locked: Bool) throws(SpaceError) -> [String] {
        guard let index = spaces.firstIndex(where: { $0.id == id }) else { throw SpaceError.unknownSpace }
        let space = spaces[index]
        guard space.profileId != profileId else { return [] }
        guard !locked else { throw SpaceError.lockedSpace }
        guard profileIds.contains(profileId) else { throw SpaceError.unknownProfile }
        keepListed(profileLeftBy: space)
        spaces[index].profileId = profileId
        pruneFavoriteTabs()  // the favourites of the profile that is left are not listed here any more
        return tabs.filter { $0.spaceId == id && !$0.isPrivate }.map(\.id)
    }

    /// The same question for a state written from outside (the synchronisation): the tabs, private ones aside, that `next` puts on another profile,
    /// because their space changed it or because they moved to a space of another one. Asked of the state before the write, which the application
    /// still needs to keep the state of their pages. A tab that `next` no longer holds is not among them.
    public func tabsChangingStore(in next: BrowserState) -> [String] {
        let before = Dictionary(spaces.map { ($0.id, $0.profileId) }, uniquingKeysWith: { first, _ in first })
        let after = Dictionary(next.spaces.map { ($0.id, $0.profileId) }, uniquingKeysWith: { first, _ in first })
        let spaceAfter = Dictionary(next.tabs.map { ($0.id, $0.spaceId) }, uniquingKeysWith: { first, _ in first })
        return tabs.filter { tab in
            guard !tab.isPrivate, let old = before[tab.spaceId], let new = spaceAfter[tab.id].flatMap({ after[$0] }) else { return false }
            return old != new
        }.map(\.id)
    }

    /// A profile that no other space uses is listed only while it has a name: it takes the one of the space that leaves it.
    private mutating func keepListed(profileLeftBy space: Space) {
        guard !spaces.contains(where: { $0.id != space.id && $0.profileId == space.profileId }), profileNames[space.profileId] == nil else { return }
        guard let name = Self.cleanName(space.name, max: Self.profileNameMax) else { return }
        setProfileName(freeProfileName(name), for: space.profileId)
    }

    /// Deletes a space and its tabs; answers the ids of those tabs so that the application frees their web views and files. The last space cannot
    /// go (a window with no space is not a state). Its profile stays, with a name, so that the data it holds can still be erased from the list.
    @discardableResult
    public mutating func deleteSpace(_ id: String) throws(SpaceError) -> [String] {
        guard let index = spaces.firstIndex(where: { $0.id == id }) else { throw SpaceError.unknownSpace }
        guard spaces.count > 1 else { throw SpaceError.lastSpace }
        let space = spaces[index]
        keepListed(profileLeftBy: space)
        let removed = tabs.filter { $0.spaceId == id }.map(\.id)
        tabs.removeAll { $0.spaceId == id }
        spaces.remove(at: index)
        activeTabBySpace[id] = nil
        if activeSpaceId == id { activeSpaceId = spaces[min(index, spaces.count - 1)].id }
        return removed
    }
}

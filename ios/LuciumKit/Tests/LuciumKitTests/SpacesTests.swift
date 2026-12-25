import Foundation
import Testing
@testable import LuciumKit

private func twoSpaces() -> BrowserState {
    var state = BrowserState(revision: 2,
                             spaces: [Space(id: "s1", name: "Work", emoji: "💼", profileId: "work"), Space(id: "s2", name: "Home", emoji: "🏠", profileId: "home")],
                             activeSpaceId: "s1", activeTabBySpace: ["s1": nil, "s2": nil])
    state.setProfileName("Travail", for: "work")
    return state
}

@Suite("Spaces and profiles in the state")
struct SpacesTests {
    // MARK: Spaces

    @Test func aNewSpaceHasItsNameItsEmojiItsProfileAndAThemeInTheMacsShape() throws {
        var state = twoSpaces()
        let space = try state.addSpace(id: "s3", name: "  Projets  ", emoji: "🧩", profileId: "home", hue: 175)
        #expect(space.name == "Projets" && space.emoji == "🧩" && space.profileId == "home")
        #expect(state.spaces.map(\.id) == ["s1", "s2", "s3"])
        #expect(state.activeSpaceId == "s1", "adding a space does not move to it")
        #expect(state.activeTab(in: "s3") == nil)
        let json = String(decoding: try JSONEncoder().encode(state), as: UTF8.self)
        #expect(json.contains("\"s3\":null"), "the new space shows no tab yet, written as null: \(json)")
        let theme = try #require(space.rest["theme"])
        guard case .object(let fields) = theme, case .array(let colors)? = fields["baseColors"] else { Issue.record("no theme: \(theme)"); return }
        #expect(colors.count == 2 && fields["harmony"] == .string("complementary") && fields["appearance"] == .string("auto"))
        #expect(space.tint == SpaceTheme.swatch(hue: 175))
    }

    @Test func aSpaceNeedsANameAnEmojiAndAProfileThatExists() throws {
        var state = twoSpaces()
        #expect(throws: BrowserState.SpaceError.emptyName) { try state.addSpace(id: "x", name: " \n ", emoji: "🧩", profileId: "home", hue: 10) }
        #expect(throws: BrowserState.SpaceError.notOneEmoji) { try state.addSpace(id: "x", name: "X", emoji: "ab", profileId: "home", hue: 10) }
        #expect(throws: BrowserState.SpaceError.notOneEmoji) { try state.addSpace(id: "x", name: "X", emoji: "", profileId: "home", hue: 10) }
        #expect(throws: BrowserState.SpaceError.notOneEmoji) { try state.addSpace(id: "x", name: "X", emoji: "7", profileId: "home", hue: 10) }
        #expect(throws: BrowserState.SpaceError.unknownProfile) { try state.addSpace(id: "x", name: "X", emoji: "🧩", profileId: "nope", hue: 10) }
        #expect(throws: BrowserState.SpaceError.idTaken) { try state.addSpace(id: "s1", name: "X", emoji: "🧩", profileId: "home", hue: 10) }
        #expect(state.spaces.count == 2, "a refused space changes nothing")
        // One emoji is one character, however it is written: a flag, a keycap, a sequence joined by zero-width joiners, a skin tone.
        for emoji in ["🇫🇷", "1️⃣", "👩‍💻", "👍🏽", "✈️"] { #expect(BrowserState.isOneEmoji(emoji), "\(emoji)") }
    }

    @Test(arguments: ["", "   ", " \n\t ", "\u{7}"]) func aFormWithABlankSpaceNameCannotBeSaved(_ name: String) {
        #expect(!BrowserState.canSaveSpace(name: name, newProfileName: nil))
        #expect(!BrowserState.canSaveSpace(name: "Projets", newProfileName: name), "a new profile needs a name too")
    }

    @Test func aFormWithANameCanBeSaved() {
        #expect(BrowserState.canSaveSpace(name: "  Projets ", newProfileName: nil))
        #expect(BrowserState.canSaveSpace(name: "Projets", newProfileName: "Travail"))
    }

    @Test func aNameIsCutToTheLimitWithoutControlCharacters() throws {
        var state = twoSpaces()
        let long = String(repeating: "é", count: 80)
        let space = try state.addSpace(id: "s3", name: "A\u{0007}B" + long, emoji: "🧩", profileId: "home", hue: 10)
        #expect(space.name.count == BrowserState.spaceNameMax && space.name.hasPrefix("AB"))
    }

    @Test func updatingASpaceChangesOnlyWhatWasAskedAndKeepsTheRest() throws {
        var state = twoSpaces()
        state.spaces[0].rest["theme"] = .object(["baseColors": .array([.string("#123456")]), "harmony": .string("custom"), "angle": .number(10)])
        state.spaces[0].rest["hideHeader"] = .bool(true)
        try state.updateSpace("s1", name: "Bureau")
        #expect(state.spaces[0].name == "Bureau" && state.spaces[0].emoji == "💼")
        #expect(state.spaces[0].tint == HexColor("#123456"), "a theme the Mac made stays when only the name changes")
        #expect(state.spaces[0].rest["hideHeader"] == .bool(true))
        try state.updateSpace("s1", hue: 30)
        #expect(state.spaces[0].tint == SpaceTheme.swatch(hue: 30), "a colour picked here makes the Mac's two-colour theme")
        #expect(state.spaces[0].rest["hideHeader"] == .bool(true))
        #expect(throws: BrowserState.SpaceError.unknownSpace) { try state.updateSpace("nope", name: "X") }
        #expect(throws: BrowserState.SpaceError.emptyName) { try state.updateSpace("s1", name: "  ") }
        #expect(state.spaces[0].name == "Bureau", "a refused change changes nothing")
    }

    @Test func changingTheProfileOfASpaceKeepsTheRestAndAnswersTheTabsToPutToSleep() throws {
        var state = twoSpaces()
        state.spaces[0].rest["theme"] = .object(["baseColors": .array([.string("#123456")])])
        state.openTab(id: "a", in: "s1", now: 1)
        state.openTab(id: "b", in: "s1", now: 2)
        state.openTab(id: "c", in: "s2", now: 3)
        state.openPrivateTab(id: "p", in: "s1", now: 4)
        let before = state.spaces[0]
        let asleep = try state.changeProfile(of: "s1", to: "home", locked: false)
        #expect(asleep.sorted() == ["a", "b"], "the private tab and the other space do not move")
        #expect(state.spaces[0].profileId == "home")
        #expect(state.spaces[0].name == before.name && state.spaces[0].emoji == before.emoji && state.spaces[0].rest == before.rest)
        #expect(state.spaces[1].profileId == "home")
        #expect(try BrowserState.decode(try JSONEncoder().encode(state)).spaces[0].profileId == "home")
    }

    @Test func theProfileASpaceLeavesStaysInTheListSoThatOneCanComeBack() throws {
        var state = twoSpaces()
        try state.changeProfile(of: "s2", to: "work", locked: false)  // "home" had no name: nothing else would list it
        #expect(state.profileIds.contains("home") && state.profileNames["home"] == "Home")
        try state.changeProfile(of: "s2", to: "home", locked: false)
        #expect(state.spaces[1].profileId == "home")
        #expect(state.profileNames["work"] == "Travail", "a profile that has a name keeps it")
    }

    @Test func theNameGivenToAProfileThatIsLeftIsNotTheOneOfAnotherProfile() throws {
        var state = twoSpaces()
        state.spaces[1].name = "travail"  // "work" is already called "Travail"
        try state.changeProfile(of: "s2", to: "work", locked: false)
        #expect(state.profileNames["home"] == "travail 2")
    }

    @Test func aLongNameIsCutToMakeRoomForTheNumber() throws {
        var state = twoSpaces()
        let long = String(repeating: "a", count: BrowserState.profileNameMax)
        state.setProfileName(long, for: "work")
        state.spaces[1].name = long
        try state.changeProfile(of: "s2", to: "work", locked: false)
        #expect(state.profileNames["home"] == String(repeating: "a", count: BrowserState.profileNameMax - 2) + " 2")
    }

    @Test func choosingTheSameProfileChangesNothing() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        let before = state
        #expect(try state.changeProfile(of: "s1", to: "work", locked: false).isEmpty)
        #expect(state == before)
    }

    @Test func aProfileChangeIsRefusedForAnUnknownSpaceAnUnknownProfileOrALockedSpace() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        let before = state
        #expect(throws: BrowserState.SpaceError.unknownSpace) { try state.changeProfile(of: "nope", to: "home", locked: false) }
        #expect(throws: BrowserState.SpaceError.unknownProfile) { try state.changeProfile(of: "s1", to: "nope", locked: false) }
        #expect(throws: BrowserState.SpaceError.lockedSpace) { try state.changeProfile(of: "s1", to: "home", locked: true) }
        #expect(state == before, "a refused change changes nothing")
    }

    @Test func aStateThatChangesTheProfileOfASpaceNamesItsTabsButThePrivateOnes() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        state.openTab(id: "b", in: "s1", now: 2)
        state.openTab(id: "c", in: "s2", now: 3)
        state.openPrivateTab(id: "p", in: "s1", now: 4)
        var next = state
        next.spaces[0].profileId = "home"
        #expect(state.tabsChangingStore(in: next).sorted() == ["a", "b"])
    }

    @Test func aStateThatChangesSomethingElseNamesNoTab() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        state.openTab(id: "c", in: "s2", now: 2)
        var next = state
        next.spaces[0].name = "Bureau"
        next.tabs[0].title = "Other"
        next.openTab(id: "new", in: "s1", now: 3)
        #expect(state.tabsChangingStore(in: next).isEmpty)
        #expect(state.tabsChangingStore(in: state).isEmpty)
    }

    @Test func aTabMovedToASpaceOfAnotherProfileIsNamedToo() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        var next = state
        next.tabs[0].spaceId = "s2"
        #expect(state.tabsChangingStore(in: next) == ["a"])
    }

    @Test func thePageOfAFavouriteOfTheProfileThatIsLeftBecomesAnOrdinaryTab() throws {
        var state = twoSpaces()
        try state.addSpace(id: "s3", name: "Other", emoji: "🧩", profileId: "work", hue: 10)
        state.addFavorite(id: "f", url: "https://f.example/", title: "F", in: "s1")
        state.openFavorite(id: "f", in: "s1", newTabId: "page", now: 1)
        state.openFavorite(id: "f", in: "s3", newTabId: "elsewhere", now: 2)
        try state.changeProfile(of: "s1", to: "home", locked: false)
        #expect(state.todayTabs(in: "s1").map(\.id) == ["page"])
        #expect(state.activeTab(in: "s1")?.id == "page", "it stays on screen")
        #expect(state.favorites(inSpace: "s3").map(\.id) == ["f"], "the favourite stays with its profile")
        #expect(state.favoriteTab("f", in: "s3")?.id == "elsewhere", "a space that keeps the profile keeps its page")
    }

    @Test func aFavouriteWithNoProfileIsLeftWithTheDefaultProfile() throws {
        var state = twoSpaces()
        try state.addSpace(id: "s3", name: "Plain", emoji: "🧩", profileId: "home", hue: 10)
        state.spaces[2].profileId = BrowserState.defaultProfileId
        state.favorites = [Favorite(id: "f", url: "https://f.example/", title: "F")]
        state.openFavorite(id: "f", in: "s3", newTabId: "page", now: 1)
        try state.changeProfile(of: "s3", to: "home", locked: false)
        #expect(state.todayTabs(in: "s3").map(\.id) == ["page"])
    }

    @Test func aPinnedTabStaysPinnedAtItsAnchorWhenItsSpaceChangesProfile() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", url: "https://a.example/", title: "A", now: 1)
        state.pin(tabId: "a")
        let rows = state.pinnedRows(in: "s1")
        try state.changeProfile(of: "s1", to: "home", locked: false)
        #expect(state.pinnedRows(in: "s1") == rows && rows.map(\.id) == ["tab:a"])
        #expect(state.tabs[0].anchorUrl == "https://a.example/")
    }

    @Test func aFolderKeepsItsTabsWhenItsSpaceChangesProfile() throws {
        var state = twoSpaces()
        state.createFolder(id: "d", name: "D", fallbackName: "D", in: "s1")
        state.openTab(id: "a", in: "s1", url: "https://a.example/", title: "A", now: 1)
        state.move(tabId: "a", toFolder: "d")
        let folders = state.folders
        try state.changeProfile(of: "s1", to: "home", locked: false)
        #expect(state.folders == folders)
        #expect(state.pinnedRows(in: "s1", inside: "d").map(\.id) == ["tab:a"])
    }

    @Test func aStateDoesNotHideATabBehindAFavouriteThatDoesNotStandForIt() throws {
        var state = twoSpaces()
        state.addFavorite(id: "w", url: "https://w.example/", title: "W", in: "s1")
        state.addFavorite(id: "h", url: "https://h.example/", title: "H", in: "s2")
        for id in ["valid", "other-profile", "missing", "pinned"] { state.openTab(id: id, in: "s1", url: "https://t.example/", title: id, now: 1) }
        for (index, favorite) in ["w", "h", "gone", "w"].enumerated() { state.tabs[index].favoriteId = favorite }
        state.tabs[3].pinned = true
        let repaired = try #require(state.consistent())
        #expect(repaired.tabs.map(\.favoriteId) == ["w", nil, nil, nil])
    }

    @Test func aNewEmojiShowsEvenOnASpaceTheMacDressedWithLetters() throws {
        var state = twoSpaces()
        state.spaces[0].rest["iconKind"] = .string("letter")
        state.spaces[0].rest["iconLetter"] = .string("TR")
        try state.updateSpace("s1", name: "Work")
        #expect(state.spaces[0].rest["iconKind"] == .string("letter"), "the name alone does not change the icon")
        try state.updateSpace("s1", emoji: "🏢")
        #expect(state.spaces[0].rest["iconKind"] == .string("emoji"))
        #expect(state.spaces[0].rest["iconLetter"] == .string("TR"), "what the Mac wrote is kept, the choice of icon is what changes")
    }

    @Test func deletingASpaceRemovesItsTabsAndAnswersTheirIdsAndMovesToANeighbour() throws {
        var state = twoSpaces()
        state.openTab(id: "a", in: "s1", now: 1)
        state.openTab(id: "b", in: "s1", now: 2)
        state.openTab(id: "c", in: "s2", now: 3)
        let removed = try state.deleteSpace("s1")
        #expect(removed.sorted() == ["a", "b"])
        #expect(state.tabs.map(\.id) == ["c"] && state.spaces.map(\.id) == ["s2"])
        #expect(state.activeSpaceId == "s2", "the space on screen was deleted: the neighbour shows")
        #expect(state.activeTabBySpace["s1"] == nil, "no pointer is left for a space that is gone")
        #expect(state.consistent() == state)
    }

    @Test func theLastSpaceCannotBeDeleted() throws {
        var state = twoSpaces()
        try state.deleteSpace("s2")
        #expect(throws: BrowserState.SpaceError.lastSpace) { try state.deleteSpace("s1") }
        #expect(throws: BrowserState.SpaceError.unknownSpace) { try state.deleteSpace("s2") }
        #expect(state.spaces.map(\.id) == ["s1"])
    }

    // MARK: Profiles

    @Test func aProfileHasANameAndSurvivesItsLastSpace() throws {
        var state = twoSpaces()
        #expect(state.profileIds == ["work", "home"])
        #expect(state.profileNames == ["work": "Travail"])
        try state.deleteSpace("s2")  // "home" has no name: it keeps the one of the space, so that it can still be found and erased
        #expect(state.profileIds == ["work", "home"], "the profile stays, with its cookies, when its last space goes")
        #expect(state.profileNames["home"] == "Home")
        #expect(!state.isProfileInUse("home") && state.isProfileInUse("work"))
    }

    @Test func aProfileMadeHereHasAnIdThatIsSafeAsAFolderAndANameThatIsNotTaken() throws {
        var state = twoSpaces()
        let id = try state.addProfile(named: "Café & Co")
        #expect(id == "cafe-co" && BrowserState.isProfileId(id))
        #expect(state.profileNames[id] == "Café & Co" && state.profileIds.contains(id))
        #expect(throws: BrowserState.SpaceError.profileNameTaken) { try state.addProfile(named: "café & co") }
        #expect(throws: BrowserState.SpaceError.emptyName) { try state.addProfile(named: "   ") }
        let second = try state.addProfile(named: "Cafe & Co!")
        #expect(second == "cafe-co-2", "the id of an existing profile is never taken, even for another name")
        #expect(try state.addProfile(named: "Private") == "private-2", "the Mac's private window keeps its profile id")
    }

    @Test func aSpaceCanUseAProfileThatHasNoSpaceYetAndSeveralSpacesCanShareOne() throws {
        var state = twoSpaces()
        let id = try state.addProfile(named: "Perso")
        try state.addSpace(id: "s3", name: "Lecture", emoji: "📚", profileId: id, hue: 55)
        try state.addSpace(id: "s4", name: "Jeux", emoji: "🎮", profileId: id, hue: 345)
        #expect(state.spaces(of: id).map(\.id) == ["s3", "s4"])
        #expect(state.profileIds == ["work", "home", id], "a profile is listed once, in the order of its first space")
    }

    @Test func aProfileInUseCannotBeRemovedAndOneThatIsNotGoesFromTheState() throws {
        var state = twoSpaces()
        let id = try state.addProfile(named: "Perso")
        #expect(throws: BrowserState.SpaceError.profileInUse) { try state.removeProfile("work") }
        #expect(throws: BrowserState.SpaceError.unknownProfile) { try state.removeProfile("nope") }
        try state.removeProfile(id)
        #expect(!state.profileIds.contains(id) && state.profileNames[id] == nil)
    }

    /// A state with no `settings` is a new profile for the privacy rules; one whose `settings` only names a profile would read as an earlier profile
    /// (the signal and the tracking parameters off). Found by the privacy tests of the application, which failed on a state made by `defaultState()`.
    @Test func namingAProfileOnAStateWithNoSettingsKeepsItANewProfileForPrivacy() throws {
        var state = twoSpaces()
        state.rest["settings"] = nil
        #expect(state.privacy == .newProfile)
        state.setProfileName("Travail", for: "work")
        #expect(state.profileNames == ["work": "Travail"])
        #expect(state.privacy == .newProfile, "naming a profile must not switch the privacy rules off")
        guard case .object(let settings)? = state.rest["settings"] else { Issue.record("no settings"); return }
        #expect(settings["protectionBaseline"] == .string("renforcee"), "the five keys a new profile of the Mac starts with")
        var none = twoSpaces()
        none.rest["settings"] = nil
        none.setProfileName(nil, for: "work")
        #expect(none.rest["settings"] == nil, "taking back a name that was never there writes nothing")
    }

    @Test func theNameOfAProfileIsWrittenWhereTheMacReadsItAndTheRestOfTheSettingsStays() throws {
        var state = twoSpaces()
        state.rest["settings"] = .object(["blockAds": .bool(true), "profileNames": .object(["work": .string("Travail")])])
        try state.addProfile(named: "Perso")
        guard case .object(let settings)? = state.rest["settings"], case .object(let names)? = settings["profileNames"] else { Issue.record("no settings"); return }
        #expect(settings["blockAds"] == .bool(true), "a setting the iPhone does not know is not lost")
        #expect(names == ["work": .string("Travail"), "perso": .string("Perso")])
        let again = try BrowserState.decode(try JSONEncoder().encode(state))
        #expect(again == state)
    }
}

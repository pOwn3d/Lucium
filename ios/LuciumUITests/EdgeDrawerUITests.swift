import XCTest

/// The iPhone's sidebar, driven the way a person does: a real drag that starts at the left edge of the screen, a tap on the dimmed page, a drag to the left.
/// The accessibility tree is read here too (the tests hosted in the application cannot: nobody listens to it there).
final class EdgeDrawerUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    /// How long a test waits for something to come or to go. On a busy runner one reading of the tree takes more than two seconds, so a wait of three reads it
    /// once and can fail on a screen that is already there. A wait ends as soon as it is answered: a quick machine loses nothing.
    private let patience: TimeInterval = 10

    /// The sidebar that slides out is the iPhone's: the iPad has its own, which none of these gestures drive.
    override func setUpWithError() throws {
        // XCTest sets a test up on the main thread.
        let pad = MainActor.assumeIsolated { UIDevice.current.userInterfaceIdiom == .pad }
        try XCTSkipIf(pad, "the sliding sidebar is the iPhone's")
    }

    private func launch(language: String = "en") -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(\(language))", "-AppleLocale", language == "fr" ? "fr_FR" : "en_US"]
        app.launch()
        // A drag sent before the first screen is drawn goes to nobody: the bar is there once its button is.
        XCTAssertTrue(app.buttons[language == "fr" ? "Afficher la barre latérale" : "Show the sidebar"].firstMatch.waitForExistence(timeout: 30), "the first screen is drawn")
        return app
    }

    private func element(_ app: XCUIApplication, _ identifier: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: identifier).firstMatch
    }

    /// A point of the window: `x` points from the left edge, `fraction` of the way down.
    private func point(_ app: XCUIApplication, x: CGFloat, down fraction: CGFloat) -> XCUICoordinate {
        app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: fraction)).withOffset(CGVector(dx: x, dy: 0))
    }

    /// The finger touches the screen 3 points from its left edge, as a thumb does, and goes to the right. Quick: a flick, which opens the sidebar whatever the
    /// distance. Slow, and held a moment where it stops: the distance decides.
    private func dragFromTheEdge(_ app: XCUIApplication, to x: CGFloat, slowly: Bool = false) {
        let start = point(app, x: 3, down: 0.45)
        let end = point(app, x: x, down: 0.45)
        if slowly {
            start.press(forDuration: 0.1, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.4)
        } else {
            start.press(forDuration: 0.1, thenDragTo: end)
        }
    }

    /// The sidebar out, for the tests that are about what comes next. The drag is made once: a drag that does not open it is a fault of the application.
    private func openTheSidebar(_ app: XCUIApplication, _ message: String = "the sidebar is out") {
        dragFromTheEdge(app, to: 300)
        XCTAssertTrue(element(app, "edge-drawer").waitForExistence(timeout: patience), message)
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testADragFromTheLeftEdgeBringsTheSidebarOutAndATapOnThePageClosesIt() {
        let app = launch()
        XCTAssertFalse(element(app, "edge-drawer").waitForExistence(timeout: 2), "the sidebar is away at launch")
        dragFromTheEdge(app, to: 260)
        XCTAssertTrue(element(app, "edge-drawer").waitForExistence(timeout: patience), "a drag from the left edge brings the sidebar out")
        attach(app, "sidebar-out")
        // The page that is left, at the right of the screen, is dimmed and is a tap away from closing the sidebar.
        point(app, x: app.windows.firstMatch.frame.width - 12, down: 0.45).tap()
        XCTAssertTrue(waitForGone(element(app, "edge-drawer")), "a tap on the dimmed page puts the sidebar away")
    }

    func testASlowDragThatStopsShortLeavesTheSidebarAwayAndAFarOneKeepsItOut() {
        let app = launch()
        dragFromTheEdge(app, to: 50, slowly: true)
        XCTAssertFalse(element(app, "edge-drawer").waitForExistence(timeout: 2), "a slow drag that stops at 50 points (of 334) does not open it")
        dragFromTheEdge(app, to: 220, slowly: true)
        XCTAssertTrue(element(app, "edge-drawer").waitForExistence(timeout: patience), "a slow drag that goes past a third of the width keeps it out")
    }

    func testAQuickShortFlickOpensTheSidebarToo() {
        let app = launch()
        dragFromTheEdge(app, to: 60)
        XCTAssertTrue(element(app, "edge-drawer").waitForExistence(timeout: patience), "a flick opens it whatever the distance")
    }

    func testADragToTheLeftOnTheSidebarPutsItAway() {
        let app = launch()
        dragFromTheEdge(app, to: 300)
        XCTAssertTrue(element(app, "edge-drawer").waitForExistence(timeout: patience))
        // An empty part of the sidebar, below its lists: a row would keep its own swipe.
        point(app, x: 250, down: 0.78).press(forDuration: 0.1, thenDragTo: point(app, x: 20, down: 0.78))
        XCTAssertTrue(waitForGone(element(app, "edge-drawer")), "a drag to the left on the sidebar puts it away")
    }

    /// The row of a tab keeps its own swipe (pin, archive, close): a drag to the left that starts on it does not put the sidebar away.
    func testASwipeToTheLeftThatStartsOnARowKeepsTheRowsSwipeAndTheSidebarOut() {
        let app = launch()
        openTheSidebar(app)
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Start page'")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience), "the blank tab is a row of the list")
        let frame = row.frame
        point(app, x: frame.midX + 60, down: frame.midY / app.windows.firstMatch.frame.height)
            .press(forDuration: 0.1, thenDragTo: point(app, x: frame.midX - 120, down: frame.midY / app.windows.firstMatch.frame.height))
        sleep(1)
        XCTAssertTrue(element(app, "edge-drawer").exists, "a swipe on a row is the row's: the sidebar stays")
        attach(app, "row-swiped")
    }

    func testHidingTheSidebarAndOpeningANewTabPutItAway() {
        let app = launch()
        openTheSidebar(app)
        // The one of the sidebar: the button of the bar, under it, takes the same name.
        element(app, "edge-drawer").buttons["Hide the sidebar"].firstMatch.tap()
        XCTAssertTrue(waitForGone(element(app, "edge-drawer")), "the button of the sidebar that hides it")

        openTheSidebar(app)
        app.buttons["New tab"].firstMatch.tap()
        XCTAssertTrue(waitForGone(element(app, "edge-drawer")), "opening a page (a new tab) puts the sidebar away")
    }

    func testTheAccessibilityTreeOffersAButtonToOpenItAndTheSidebarIsAModalGroup() {
        let app = launch()
        let opener = app.buttons["Show the sidebar"].firstMatch
        XCTAssertTrue(opener.waitForExistence(timeout: patience), "a person who cannot drag from the edge finds a button")
        XCTAssertTrue(element(app, "bar-sidebar").exists, "that button is the bar's")
        openTheSidebar(app)
        let drawer = element(app, "edge-drawer")
        XCTAssertEqual(drawer.label, "Sidebar")
        XCTAssertTrue(waitForGone(opener), "the button is for the closed sidebar: with it out, the page is not read")
        XCTAssertTrue(waitForGone(element(app, "bar-sidebar")), "nor is it there under another name")
    }

    func testTheSidebarIsInFrenchToo() {
        let app = launch(language: "fr")
        openTheSidebar(app)
        let drawer = element(app, "edge-drawer")
        XCTAssertEqual(drawer.label, "Barre latérale")
        XCTAssertTrue(app.buttons["Masquer la barre latérale"].firstMatch.exists)
    }

    private func waitForGone(_ element: XCUIElement) -> Bool {
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: element)
        return XCTWaiter.wait(for: [gone], timeout: patience) == .completed
    }

    /// The sidebar as the simulator really draws it, in both languages: the pictures are attached to the result, to be read. The scheme is the simulator's
    /// (`xcrun simctl ui <device> appearance dark`); `TEST_RUNNER_LUCIUM_UI_SCHEME` (`xcodebuild`) says which it was set to, for the pictures' names.
    func testPicturesOfTheSidebarInBothLanguages() {
        let scheme = ProcessInfo.processInfo.environment["LUCIUM_UI_SCHEME"] ?? "light"
        for language in ["en", "fr"] {
            let app = launch(language: language)
            openTheSidebar(app, "\(language), \(scheme)")
            sleep(1)
            attach(app, "sidebar-\(language)-\(scheme)")
            app.terminate()
        }
    }

    /// The appearance setting, as the simulator draws it: the list, the page, then the whole application in each choice. Pictures are attached to the
    /// result (and written to `LUCIUM_UI_SHOTS` when it is set, to be read by the person who asked for them).
    func testPicturesOfTheAppearanceSetting() {
        for (language, settings, appearance, dark, light) in [("en", "Settings", "Appearance", "Dark", "Light"), ("fr", "Réglages", "Apparence", "Sombre", "Clair")] {
            let app = launch(language: language)
            let gear = app.buttons[settings].firstMatch
            XCTAssertTrue(gear.waitForExistence(timeout: patience), "\(language): the gear of the bottom bar")
            gear.tap()
            let row = app.staticTexts[appearance].firstMatch
            XCTAssertTrue(row.waitForExistence(timeout: patience), "\(language): the settings list has the appearance row")
            attach(app, "settings-\(language)")
            row.tap()
            let darkRow = app.buttons[dark].firstMatch
            XCTAssertTrue(darkRow.waitForExistence(timeout: patience))
            darkRow.tap()
            sleep(1)
            attach(app, "appearance-dark-\(language)")
            app.buttons[light].firstMatch.tap()
            sleep(1)
            attach(app, "appearance-light-\(language)")
            app.terminate()
        }
    }

    private func timed(_ app: XCUIApplication, _ element: XCUIElement, _ what: String) -> Bool {
        let start = Date()
        let soon = element.waitForExistence(timeout: 3)
        if !soon {
            print("DIAG late \(what) after \(Date().timeIntervalSince(start))")
            for line in app.debugDescription.split(separator: "\n") { print("DIAG tree \(line)") }
        }
        let found = soon || element.waitForExistence(timeout: patience - 3)
        print("DIAG \(what): \(found) in \(Date().timeIntervalSince(start))")
        return found
    }

    /// The ready themes in the form of a space, as the simulator draws them: the form, then a ready theme picked, saved, and found again when the form is
    /// opened a second time. Pictures are attached to the result (and written to `LUCIUM_UI_SHOTS` when it is set).
    func testPicturesOfTheReadyThemesAndTheChoiceIsKept() {
        for (language, settings, spaces, edit, save, theme) in [("en", "Settings", "Spaces and profiles", "Edit", "Save", "Dracula"),
                                                                ("fr", "Réglages", "Espaces et profils", "Modifier", "Enregistrer", "Dracula")] {
            let app = launch(language: language)
            let gear = app.buttons[settings].firstMatch
            XCTAssertTrue(timed(app, gear, "\(language): the gear of the bottom bar"), "\(language): the gear of the bottom bar")
            gear.tap()
            let row = app.staticTexts[spaces].firstMatch
            XCTAssertTrue(timed(app, row, "\(language): the settings list has the spaces row"), "\(language): the settings list has the spaces row")
            row.tap()
            for round in 1...2 {
                print("DIAG round \(round)")
                let space = app.buttons.matching(NSPredicate(format: "label CONTAINS 'tab' OR label CONTAINS 'onglet'")).firstMatch
                XCTAssertTrue(timed(app, space, "\(language): a space in the list"), "\(language): a space in the list")
                space.swipeLeft()
                let editButton = app.buttons[edit].firstMatch
                XCTAssertTrue(timed(app, editButton, "\(language): the swipe offers Edit"), "\(language): the swipe offers Edit")
                editButton.tap()
                let swatch = app.buttons[theme].firstMatch
                var scrolls = 0
                while !swatch.isHittable && scrolls < 6 { app.swipeUp(); scrolls += 1 }
                XCTAssertTrue(timed(app, swatch, "\(language): the form offers \(theme)"), "\(language): the form offers \(theme)")
                if round == 1 {
                    attach(app, "ready-themes-\(language)")
                    swatch.tap()
                    attach(app, "ready-themes-picked-\(language)")
                    app.buttons[save].firstMatch.tap()
                } else {
                    XCTAssertTrue(swatch.isSelected, "\(language): the theme saved is the one selected when the form opens again")
                    attach(app, "ready-themes-kept-\(language)")
                }
            }
            app.terminate()
        }
    }

    /// Temporary: the way to the list of the spaces, again and again. What is late after three seconds is described, then given its time.
    func testZZTheWayToTheSpaces() {
        var lost = 0
        for turn in 1...90 {
            let (language, settings, spaces) = turn % 3 == 0 ? ("fr", "Réglages", "Espaces et profils") : ("en", "Settings", "Spaces and profiles")
            let start = Date()
            let app = launch(language: language)
            let gear = app.buttons[settings].firstMatch
            _ = timed(app, gear, "gear")
            gear.tap()
            let row = app.staticTexts[spaces].firstMatch
            _ = timed(app, row, "row")
            print("DIAG row frame \(row.frame)")
            row.tap()
            let space = app.buttons.matching(NSPredicate(format: "label CONTAINS 'tab' OR label CONTAINS 'onglet'")).firstMatch
            if !timed(app, space, "space") { lost += 1; print("DIAG LOST turn \(turn)") }
            print("DIAG turn \(turn) ends at \(Date().timeIntervalSince(start))")
            app.terminate()
        }
        XCTAssertEqual(lost, 0)
    }
}

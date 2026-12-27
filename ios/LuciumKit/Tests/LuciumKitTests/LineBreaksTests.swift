import XCTest
@testable import LuciumKit

final class LineBreaksTests: XCTestCase {
    func testALineBreaksAtSpacesAndAfterAHyphenOnly() {
        XCTAssertEqual(LineBreaks.pieces(of: "Synchroniser avec  mon Mac\n(DuckDuckGo)"), ["Synchroniser", "avec", "mon", "Mac", "(DuckDuckGo)"])
        XCTAssertEqual(LineBreaks.pieces(of: "au-dessus"), ["au-", "dessus"])
        XCTAssertEqual(LineBreaks.pieces(of: "«\u{00A0}Aujourd’hui\u{00A0}»\u{202F}: oui"), ["«\u{00A0}Aujourd’hui\u{00A0}»\u{202F}:", "oui"])
        XCTAssertEqual(LineBreaks.pieces(of: ""), [])
    }
}

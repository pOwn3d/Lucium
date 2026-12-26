import SwiftUI
import XCTest
@testable import Lucium

/// A word wider than its line is drawn smaller, on one line, instead of being hyphenated. Measured on the views as SwiftUI lays them out.
@MainActor final class WholeWordsTests: XCTestCase {
    private func height(_ view: some View, width: CGFloat, size: DynamicTypeSize) -> CGFloat {
        UIHostingController(rootView: view.environment(\.dynamicTypeSize, size)).sizeThatFits(in: CGSize(width: width, height: 10_000)).height
    }

    func testAWordWiderThanItsLineStaysOnOneLine() {
        let line = height(Text(verbatim: "A"), width: 1000, size: .accessibility5)
        for word in ["Synchronisation", "(DuckDuckGo)"] {
            // The witness: the system's text does cut this word at this width.
            XCTAssertGreaterThan(height(Text(verbatim: word), width: 260, size: .accessibility5), line * 1.5, word)
            XCTAssertLessThanOrEqual(height(WholeWords(verbatim: word), width: 260, size: .accessibility5), line, word)
        }
    }

    func testWordsThatFitKeepTheSizeThePersonChose() {
        for size in [DynamicTypeSize.large, .accessibility5] {
            XCTAssertEqual(height(WholeWords(verbatim: "Un mot"), width: 1000, size: size), height(Text(verbatim: "Un mot"), width: 1000, size: size), accuracy: 0.5)
        }
    }
}

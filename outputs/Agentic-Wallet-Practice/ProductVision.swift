// Read one sanitised image at a time on stdin. No image file, wallet data or network.
import Foundation
import Vision
func analyze(_ data: Data) throws -> Data {
guard !data.isEmpty && data.count <= 1048576 else { return Data("{}".utf8) }
let handler = VNImageRequestHandler(data: data, options: [:])
let codes = VNDetectBarcodesRequest()
codes.symbologies = [.qr, .aztec, .dataMatrix]
guard (try? handler.perform([codes])) != nil else { return Data("{}".utf8) }
guard codes.results?.isEmpty == true else { return Data("{\"blocked\":true}".utf8) }
let ocr = VNRecognizeTextRequest()
ocr.revision = VNRecognizeTextRequestRevision2
ocr.recognitionLevel = .accurate
ocr.usesLanguageCorrection = false
ocr.recognitionLanguages = ["en-US"]
let objects = VNClassifyImageRequest()
// One classifier being unavailable must not discard the other result.
do { try handler.perform([ocr]) } catch {}
do { try handler.perform([objects]) } catch {}
var uncertain = false
let words = (ocr.results ?? []).prefix(32).compactMap { item -> String? in
    guard let top = item.topCandidates(1).first, top.confidence >= 0.5 else { return nil }
    if top.confidence < 0.65 { uncertain = true }
    return String(top.string.prefix(100))
}
let tags: [[String: Any]] = (objects.results ?? []).prefix(12).map {
    ["identifier": $0.identifier, "confidence": $0.confidence]
}
let result = try JSONSerialization.data(withJSONObject: ["words": words, "tags": tags, "uncertain": uncertain])
return result
}

// A single bounded worker keeps models warm during a short search session.
// Each frame has its own autorelease pool and no on-disk representation.
while let line = readLine() {
    autoreleasepool {
        guard line.utf8.count <= 1400000, let data = Data(base64Encoded: line) else {exit(1)}
        let output = (try? analyze(data)) ?? Data("{}".utf8)
        FileHandle.standardOutput.write(output + Data([10]))
    }
}

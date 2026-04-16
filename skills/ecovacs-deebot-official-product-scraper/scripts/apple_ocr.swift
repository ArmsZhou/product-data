import Foundation
import Vision
import AppKit

let imagePath = CommandLine.arguments[1]
let url = URL(fileURLWithPath: imagePath)
let image = NSImage(contentsOf: url)!
let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil)!

let request = VNRecognizeTextRequest()
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.recognitionLevel = .accurate

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
try handler.perform([request])

let observations = request.results ?? []
for observation in observations {
    guard let top = observation.topCandidates(1).first else { continue }
    print(top.string)
}

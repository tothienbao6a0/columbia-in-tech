// Cuts each person out of their photo and finds their face, with macOS Vision.
// swiftc -O cut.swift -o cut && ./cut <out dir> <photo.jpg>...   (see grade.py)
import AppKit
import CoreImage
import Vision

let context = CIContext()
let out = CommandLine.arguments[1]
for path in CommandLine.arguments.dropFirst(2) {
  let url = URL(fileURLWithPath: path)
  let name = url.deletingPathExtension().lastPathComponent
  // Three times the size, so the outline is finer than the photo's own pixels.
  let photo = CIImage(contentsOf: url)!.transformed(by: .init(scaleX: 3, y: 3))
  let handler = VNImageRequestHandler(cgImage: context.createCGImage(photo, from: photo.extent)!)
  let person = VNGenerateForegroundInstanceMaskRequest()
  let face = VNDetectFaceRectanglesRequest()
  try! handler.perform([person, face])
  let found = person.results!.first!
  let mask = CIImage(cvPixelBuffer: try! found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler))
  let image = context.createCGImage(mask, from: mask.extent, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())!
  try! NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(name).png"))
  let box = face.results!.max { $0.boundingBox.width < $1.boundingBox.width }!.boundingBox
  print(name, String(format: "%.3f %.3f %.3f", box.midX, 1 - box.midY, box.height))
}

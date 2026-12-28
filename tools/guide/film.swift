// Turns the pictures <folder>/frame-0000.png and so on into a film: H.264 in an MP4. Without sound, Telegram plays it by itself.
//
//   swift film.swift <folder> <pictures per second> <film.mp4> [<sound.wav>]
import AVFoundation
import ImageIO

let (folder, rate, target) = (CommandLine.arguments[1], Int32(CommandLine.arguments[2])!, URL(fileURLWithPath: CommandLine.arguments[3]))
let names = try FileManager.default.contentsOfDirectory(atPath: folder).filter { $0.hasPrefix("frame-") }.sorted()

func picture(_ name: String) -> CGImage {
  let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: "\(folder)/\(name)") as CFURL, nil)!
  return CGImageSourceCreateImageAtIndex(source, 0, nil)!
}
let (width, height) = (picture(names[0]).width, picture(names[0]).height)

try? FileManager.default.removeItem(at: target)
let writer = try AVAssetWriter(outputURL: target, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true // it starts before all of it has arrived
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
  AVVideoCompressionPropertiesKey: [
    AVVideoQualityKey: 0.65, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoMaxKeyFrameIntervalKey: rate * 4, AVVideoExpectedSourceFrameRateKey: rate,
  ],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
])
writer.add(input)

// The sound
var speak: () -> Void = {}
if CommandLine.arguments.count > 4 {
  let asset = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[4]))
  let reader = try AVAssetReader(asset: asset)
  let output = AVAssetReaderTrackOutput(track: asset.tracks(withMediaType: .audio)[0], outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
  reader.add(output)
  let voice = AVAssetWriterInput(mediaType: .audio, outputSettings: [
    AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 96000,
  ])
  voice.expectsMediaDataInRealTime = false
  writer.add(voice)
  speak = {
    guard reader.startReading() else { fatalError("\(reader.error!)") }
    while let part = output.copyNextSampleBuffer() {
      while !voice.isReadyForMoreMediaData { usleep(2000) }
      voice.append(part)
    }
    voice.markAsFinished()
  }
}
guard writer.startWriting() else { fatalError("\(writer.error!)") }
writer.startSession(atSourceTime: .zero)
let speaking = DispatchGroup()
DispatchQueue.global().async(group: speaking) { speak() } // at the same time, because the film has both side by side

for (i, name) in names.enumerated() {
  autoreleasepool {
    while !input.isReadyForMoreMediaData { usleep(2000) }
    var made: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &made)
    let buffer = made!
    // The colours stay as they are in the pictures.
    for (key, value) in [
      (kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_709_2), (kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_ITU_R_709_2),
      (kCVImageBufferYCbCrMatrixKey, kCVImageBufferYCbCrMatrix_ITU_R_709_2),
    ] { CVBufferSetAttachment(buffer, key, value, .shouldPropagate) }
    CVPixelBufferLockBaseAddress(buffer, [])
    let canvas = CGContext(
      data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
    canvas.draw(picture(name), in: CGRect(x: 0, y: 0, width: width, height: height))
    CVPixelBufferUnlockBaseAddress(buffer, [])
    adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(i), timescale: rate))
  }
}
input.markAsFinished()
speaking.wait()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { fatalError("\(writer.error!)") }
let size = try FileManager.default.attributesOfItem(atPath: target.path)[.size] as! Int
print("PASS film, \(names.count) pictures, \(Double(names.count) / Double(rate)) seconds, \(size / 1024) KB")

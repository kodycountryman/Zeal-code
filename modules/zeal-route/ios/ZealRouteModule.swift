import ExpoModulesCore
import MapKit

// ─────────────────────────────────────────────────────────────────
// Expo Module — walking directions from Apple MapKit (MKDirections).
//
//   nearbyPlaces(center, radius)  trails, greenways and parks near a point (Apple Maps search).
//   walkingRoute(from, to)  one walking leg between two points: the line, the
//                           distance and time, and the turn steps (text from Apple,
//                           street names included, plus where on the line each starts).
//
// No key and no cost. Apple limits directions requests per app (about 50 a minute),
// so the planner keeps the number of legs it asks for small.
// ─────────────────────────────────────────────────────────────────

public class ZealRouteModule: Module {

    private func coordinate(_ value: [String: Double]) throws -> CLLocationCoordinate2D {
        guard let lat = value["latitude"], let lon = value["longitude"],
              abs(lat) <= 90, abs(lon) <= 180 else {
            throw Exception(name: "InvalidCoordinate", description: "latitude and longitude are required")
        }
        return CLLocationCoordinate2D(latitude: lat, longitude: lon)
    }

    public func definition() -> ModuleDefinition {
        Name("ZealRoute")

        Function("isAvailable") { () -> Bool in true }


        // Trails, greenways and parks around a point, nearest first. Apple Maps search, no key.
        AsyncFunction("nearbyPlaces") { (center: [String: Double], radius: Double) async throws -> [[String: Any]] in
            let middle = try self.coordinate(center)
            let span = max(500.0, min(radius, 25000.0))
            let region = MKCoordinateRegion(center: middle, latitudinalMeters: span * 2, longitudinalMeters: span * 2)
            let here = CLLocation(latitude: middle.latitude, longitude: middle.longitude)
            let keywords = ["trail", "greenway", "park", "preserve", "nature", "trailhead", "riverwalk", "boardwalk"]
            var found: [String: [String: Any]] = [:]

            for query in ["running trail", "greenway trail", "park"] {
                let request = MKLocalSearch.Request()
                request.naturalLanguageQuery = query
                request.region = region
                request.resultTypes = .pointOfInterest
                guard let response = try? await MKLocalSearch(request: request).start() else { continue }
                for item in response.mapItems {
                    guard let name = item.name, !name.isEmpty else { continue }
                    let lower = name.lowercased()
                    let category = item.pointOfInterestCategory
                    let isPark = category == .park || category == .nationalPark
                    let named = keywords.contains { lower.contains($0) }
                    guard isPark || named else { continue }
                    let coord = item.placemark.coordinate
                    let away = here.distance(from: CLLocation(latitude: coord.latitude, longitude: coord.longitude))
                    if away > span { continue }
                    let kind = (lower.contains("trail") || lower.contains("greenway") || lower.contains("riverwalk") || lower.contains("boardwalk")) ? "trail" : "park"
                    found[name + "|" + String(format: "%.3f,%.3f", coord.latitude, coord.longitude)] = [
                        "name": name,
                        "kind": kind,
                        "latitude": coord.latitude,
                        "longitude": coord.longitude,
                        "distanceMeters": away,
                    ]
                }
            }
            return found.values
                .sorted { ($0["distanceMeters"] as? Double ?? 0) < ($1["distanceMeters"] as? Double ?? 0) }
                .prefix(20)
                .map { $0 }
        }

        AsyncFunction("walkingRoute") { (from: [String: Double], to: [String: Double]) async throws -> [String: Any]? in
            let request = MKDirections.Request()
            request.source = MKMapItem(placemark: MKPlacemark(coordinate: try self.coordinate(from)))
            request.destination = MKMapItem(placemark: MKPlacemark(coordinate: try self.coordinate(to)))
            request.transportType = .walking
            request.requestsAlternateRoutes = false

            let response: MKDirections.Response
            do {
                response = try await MKDirections(request: request).calculate()
            } catch {
                // No route (water, no connecting path) and rate limits both land here; the app treats nil as "no route".
                return nil
            }
            guard let route = response.routes.first else { return nil }

            let coords = route.polyline.coordinates
            var points: [[Double]] = []
            points.reserveCapacity(coords.count)
            for c in coords { points.append([c.latitude, c.longitude]) }

            // Each step's polyline starts where the last one ended, so the index of the
            // first point of a step is the number of points before it (minus shared joins).
            var steps: [[String: Any]] = []
            var index = 0
            for step in route.steps {
                let count = step.polyline.pointCount
                if step.distance > 0 || !step.instructions.isEmpty {
                    steps.append([
                        "instruction": step.instructions,
                        "distanceMeters": step.distance,
                        "startIndex": max(0, min(index, max(points.count - 1, 0))),
                    ])
                }
                index += max(count - 1, 0)
            }

            return [
                "distanceMeters": route.distance,
                "durationSec": route.expectedTravelTime,
                "points": points,
                "steps": steps,
            ]
        }
    }
}

private extension MKMultiPoint {
    var coordinates: [CLLocationCoordinate2D] {
        var out = [CLLocationCoordinate2D](repeating: kCLLocationCoordinate2DInvalid, count: pointCount)
        getCoordinates(&out, range: NSRange(location: 0, length: pointCount))
        return out
    }
}

import React from "react";
import Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Iteration } from "../gen/SessionService_pb";

type Props = {
  mapDataHandler: Function;
  resetting: boolean;
};

type State = {};
export class RMap extends React.Component<Props, State> {
  private map = null;
  private container = React.createRef<HTMLDivElement>();

  private oldOdoX = null;
  private oldOdoY = null;
  private oldTrueY = null;
  private oldTrueX = null;
  private oldBestY = null;
  private oldBestX = null;
  private timesHandledMapData = 0;
  private bestPath = null;
  private odoPathLayerGroup = null;
  private truePath = null;
  private particles = null;
  private landmarks = null;
  private refreshStaticMapLayersRequested = true;
  private overlayLayersControl = null;

  constructor(props) {
    super(props);
    this.handleMapData = this.handleMapData.bind(this);
    this.resetMap = this.resetMap.bind(this);
  }

  componentDidMount() {
    this.initialize();
    this.props.mapDataHandler(this.handleMapData);
  }

  componentWillUnmount() {
    this.map = null;
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.resetting == false && this.props.resetting == true) {
      this.resetMap();
    }
  }

  resetMap() {
    this.map.off();
    this.map.remove();
    this.initialize();
  }

  initialize() {
    // The circle the simulated robot drives laps of, with room for its odometry to drift
    // (x up the map, y across it)
    // const startBounds = [[90, 150], [230, 470]];
    // const startBounds = [[50, 55], [360, 320]];
    const startBounds = [
      [58, 129],
      [298, 369]
    ];

    this.oldOdoX = null;
    this.oldOdoY = null;
    this.oldTrueY = null;
    this.oldTrueX = null;
    this.oldBestY = null;
    this.oldBestX = null;
    this.timesHandledMapData = 0;
    this.map = Leaflet.map(this.container.current, {
      crs: Leaflet.CRS.Simple,
      preferCanvas: true,
      minZoom: 0
    });
    // Newer versions of Leaflet add a flag to its name
    this.map.attributionControl.setPrefix(
      '<a href="https://leafletjs.com">Leaflet</a>'
    );
    this.map.fitBounds(startBounds);
    this.bestPath = Leaflet.geoJSON(null, {
      style: {
        color: "blue",
        weight: 4,
        opacity: 0.3
      }
    });
    this.odoPathLayerGroup = Leaflet.geoJSON(null, {
      style: {
        color: "red",
        weight: 4,
        opacity: 0.3
      }
    });
    this.truePath = Leaflet.geoJSON(null, {
      style: {
        color: "green",
        weight: 4,
        opacity: 0.3
      }
    });
    this.particles = Leaflet.layerGroup([]);
    this.landmarks = Leaflet.layerGroup([]);
    this.refreshStaticMapLayersRequested = true;
    const overlayLayers = {
      "FastSLAM Path": this.bestPath,
      "Odometric Path": this.odoPathLayerGroup,
      "True Path": this.truePath,
      "Particles (experimental!)": this.particles,
      Landmarks: this.landmarks
    };

    // Leaflet will stop displaying new data after a
    // reconnection unless its layers are reset
    if (this.overlayLayersControl != null) {
      this.map.removeControl(this.overlayLayersControl);
      // The map is new here and has no layers yet, so this part never runs
      /* istanbul ignore next -- @preserve */
      this.map.eachLayer(layer => {
        this.map.removeLayer(layer);
      });
    }
    this.map.addLayer(this.bestPath);
    this.map.addLayer(this.odoPathLayerGroup);
    this.map.addLayer(this.truePath);
    this.map.addLayer(this.particles);
    this.map.addLayer(this.landmarks);

    this.overlayLayersControl = Leaflet.control.layers(null, overlayLayers);
    this.overlayLayersControl.addTo(this.map);
    console.log("map initialized");
  }

  // It is prohibitively expensive to handle new map data by passing it as new props
  handleMapData(iteration: Iteration) {
    // Unmodifed Leaflet isn't really designed to render
    // a large number of particles in realtime
    // TODO: use a more efficent Canvas, or WebGL, based renderer?
    this.timesHandledMapData++;
    if (this.timesHandledMapData > 2000) {
      this.map.removeLayer(this.particles);
    }

    const particleLayersList = iteration.particles
      .slice(0, Math.min(iteration.particles.length, 10))
      .map(pnt => {
        return Leaflet.circleMarker([pnt.x, pnt.y], {
          radius: 1,
          opacity: 0.1
        });
      });
    const newParticlesLayerGroup = Leaflet.layerGroup(particleLayersList);
    this.particles.addLayer(newParticlesLayerGroup);

    const odoY = iteration.odoPose.y;
    const odoX = iteration.odoPose.x;
    if (this.oldOdoY && this.oldOdoX) {
      this.odoPathLayerGroup.addData({
        type: "LineString",
        coordinates: [
          [this.oldOdoY, this.oldOdoX],
          [odoY, odoX]
        ]
      });
    }
    this.oldOdoY = odoY;
    this.oldOdoX = odoX;

    const trueY = iteration.truePose.y;
    const trueX = iteration.truePose.x;
    if (this.oldTrueY && this.oldTrueX) {
      this.truePath.addData({
        type: "LineString",
        coordinates: [
          [this.oldTrueY, this.oldTrueX],
          [trueY, trueX]
        ]
      });
    }
    this.oldTrueY = trueY;
    this.oldTrueX = trueX;

    const bestY = iteration.bestPose.y;
    const bestX = iteration.bestPose.x;
    if (this.oldBestY && this.oldBestX) {
      this.bestPath.addData({
        type: "LineString",
        coordinates: [
          [this.oldBestY, this.oldBestX],
          [bestY, bestX]
        ]
      });
    }
    this.oldBestY = bestY;
    this.oldBestX = bestX;
  }

  render() {
    return <div className="map" ref={this.container} />;
  }
}

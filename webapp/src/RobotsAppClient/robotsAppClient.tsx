import React from "react";
import {
  Client,
  Code,
  ConnectError,
  Transport,
  createClient
} from "@connectrpc/connect";
import { createGrpcWebTransport } from "@connectrpc/connect-web";
import {
  Button,
  ButtonGroup,
  ButtonToolbar,
  Card,
  Container,
  Modal,
  Row,
  Col
} from "react-bootstrap";
import { SessionService } from "../gen/SessionService_pb";
import { CtrlForm } from "./ctrlForm";
import { RMap } from "./rMap";
import { StartButton } from "./startButton";
import "../../css/robotApp.css";

const MIN_RECONNECT_WAIT_MS = 1000;
const MAX_RECONNECT_WAIT_MS = 30000;

type Props = { transport: Transport };
type State = {
  connected: string;
  showHelpModal: boolean;
  isRunning: boolean;
  resetting: boolean;
};

export class RobotsApp extends React.Component<Props, State> {
  static defaultProps = {
    transport: createGrpcWebTransport({
      // Relative to the page, so it also works under a path prefix
      baseUrl: new URL(".", document.baseURI).href
    })
  };

  private handleMapData: Function = null;
  private kaly2: Client<typeof SessionService> = null;
  private subscription: AbortController = null;
  private robotSessionId: bigint = null;

  constructor(props) {
    super(props);
    this.state = {
      connected: "uninitialized",
      showHelpModal: false,
      isRunning: true, // to prevent StartButton from flashing on page load
      resetting: false
    };

    this.openHelpModal = this.openHelpModal.bind(this);
    this.closeHelpModal = this.closeHelpModal.bind(this);
    this.setHandleMapData = this.setHandleMapData.bind(this);

    this.handleStartButtonClick = this.handleStartButtonClick.bind(this);
    this.handleResetButtonClick = this.handleResetButtonClick.bind(this);

    this.onCtrlMsg = this.onCtrlMsg.bind(this);

    this.kaly2 = createClient(SessionService, this.props.transport);
  }

  componentDidMount() {
    this.subscribe();
  }

  // Shows a new robot, and another one whenever the connection to it is lost
  async subscribe() {
    this.subscription?.abort();
    this.subscription = new AbortController();
    const { signal } = this.subscription;
    let wait = MIN_RECONNECT_WAIT_MS;

    while (!signal.aborted) {
      try {
        const responses = this.kaly2.subscribeNew({}, { signal });
        for await (const { robotSessionId, iteration } of responses) {
          // The last steps of a robot that was reset
          if (signal.aborted) {
            return;
          }
          if (robotSessionId != this.robotSessionId) {
            this.robotSessionId = robotSessionId;
            wait = MIN_RECONNECT_WAIT_MS;
            this.setState({ connected: "connected", resetting: false });
            console.log("connected");
            // New robots start driving by themselves
            if (!this.state.isRunning) {
              this.changeRobot(this.modifySessionSettings(false));
            }
          }
          // There's none in the messages that only keep the connection open
          if (iteration) {
            this.handleMapData(iteration);
          }
        }
      } catch (error) {
        if (!signal.aborted) {
          console.log(error);
        }
      }

      if (!signal.aborted) {
        this.setState({ connected: "disconnected", resetting: true });
        console.log("disconnected");
        await new Promise(resolve => setTimeout(resolve, wait));
        wait = Math.min(2 * wait, MAX_RECONNECT_WAIT_MS);
      }
    }
  }

  modifySessionSettings(shouldRun: boolean) {
    return this.kaly2.modifySessionSettings({
      robotSessionId: this.robotSessionId,
      shouldRun
    });
  }

  // Whether the robot could be changed
  async changeRobot(change: Promise<unknown>) {
    try {
      await change;
      return true;
    } catch (error) {
      console.log(error);
      // The website's server that knew this robot was replaced, for example by a newer version
      if (ConnectError.from(error).code == Code.NotFound) {
        this.reset();
      }
      return false;
    }
  }

  reset() {
    this.setState({
      resetting: true
    });
    this.subscribe();
  }

  onCtrlMsg(slamSettings) {
    this.changeRobot(
      this.kaly2.modifySlamSettings({
        robotSessionId: this.robotSessionId,
        ...slamSettings
      })
    );
  }

  setHandleMapData(handleMapData) {
    this.handleMapData = handleMapData;
  }

  componentWillUnmount() {
    this.subscription.abort();
  }

  openHelpModal() {
    this.setState({
      showHelpModal: true
    });
  }

  closeHelpModal() {
    this.setState({
      showHelpModal: false
    });
  }

  async handleStartButtonClick() {
    if (this.state.connected == "connected") {
      const shouldRun = !this.state.isRunning;
      if (await this.changeRobot(this.modifySessionSettings(shouldRun))) {
        this.setState({ isRunning: shouldRun });
      }
    }
  }

  handleResetButtonClick() {
    if (this.state.connected == "connected") {
      this.reset();
    }
  }

  render() {
    return (
      <div>
        <Modal show={this.state.showHelpModal} onHide={this.closeHelpModal}>
          <Modal.Header closeButton>
            <Modal.Title>
              What do these settings do? And what is FastSLAM?
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <h5>What is FastSLAM?</h5>
            <p>
              FastSLAM is an algorithm that lets an agent like a robot keep an
              accurate map with information about where it has been, and what it
              has seen, using odometric and laser or video sensor data.
            </p>
            <p>
              A robot implementing FastSLAM has particles each representing a
              possible robot pose (position and orientation). For a given step
              of the algorithm, the robot combines odometry and measurements to
              all the features that its sensors can see, as if from each of its
              particles. If a feature has been seen before in the position that
              a particle expects, (i.e. it corresponds to a landmark, the weight
              of the particle is adjusted based on how good the match is.
              Otherwise the feature is added as a new landmark. Finally, the
              particles are replaced with copies of the highest weighted
              particles. You can read more{" "}
              <a href="http://robots.stanford.edu/papers/montemerlo.fastslam-tr.pdf">
                here.
              </a>
            </p>
            <h5>Number of Particles:</h5> FastSLAM is O(mlog(n)) where m is the
            number of particles, and n the number of landmarks. While more
            particles cause better accuracy, in aggregate they are expensive,
            and you may get excellent results even with 5-10 particles! There is
            experimental support for viewing up to 10.
            <p />
            <h5>Hypothetical sensor distance & angle variances:</h5>
            <p>
              {
                "FastSLAM guesses the accuracy of its sensors. The real standard deviations for a measurement from this robot's sensor are 0.01 distance units (same as the odometry) and 0.001 radians (1/10th the odometry standard deviation). Tuning the guesses may produce better results."
              }
            </p>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={this.closeHelpModal}>
              Close
            </Button>
          </Modal.Footer>
        </Modal>
        <Container>
          <Row>
            <Col xs={12} lg={{ span: 8, order: 2 }}>
              <Card body className="mb-4">
                <RMap
                  resetting={this.state.resetting}
                  mapDataHandler={this.setHandleMapData}
                />
              </Card>
            </Col>
            <Col xs={12} lg={{ span: 4, order: 1 }}>
              <Card className="mb-4">
                <Card.Header>FastSLAM Settings</Card.Header>
                <Card.Body>
                  <CtrlForm
                    openHelpModal={this.openHelpModal}
                    connected={this.state.connected}
                    onCtrlMsg={this.onCtrlMsg}
                  />
                </Card.Body>
              </Card>
              <Card className="mb-4">
                <Card.Header>Simulation Settings</Card.Header>
                <Card.Body>
                  <ButtonToolbar className="gap-2">
                    <ButtonGroup>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={this.handleResetButtonClick}
                      >
                        <i className="bi bi-x-circle" /> Reset Simulation
                      </Button>
                    </ButtonGroup>
                    <ButtonGroup>
                      <StartButton
                        running={this.state.isRunning}
                        onClick={this.handleStartButtonClick}
                      />
                    </ButtonGroup>
                  </ButtonToolbar>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Container>
      </div>
    );
  }
}

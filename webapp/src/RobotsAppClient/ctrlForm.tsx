import React from "react";
import { Button, ButtonGroup, ButtonToolbar, Form } from "react-bootstrap";
import Validator from "validator";

type Props = {
  connected: string;
  openHelpModal;
  onCtrlMsg: Function;
};

type State = {
  numParticles: string;
  sensorDistVar: string;
  sensorAngVar: string;
};

export class CtrlForm extends React.Component<Props, State> {
  private MAX_PARTICLES = 100;
  private DEFAULT_NUM_PARTICLES = 20;
  private DEFAULT_DIST_VAR = 0.5;
  private DEFAULT_ANG_VAR = 0.01;

  constructor(props) {
    super(props);
    this.state = {
      numParticles: "",
      sensorDistVar: "",
      sensorAngVar: ""
    };

    this.handleNumParticlesChange = this.handleNumParticlesChange.bind(this);
    this.handleSensorDistVarChange = this.handleSensorDistVarChange.bind(this);
    this.handleSensorAngVarChange = this.handleSensorAngVarChange.bind(this);
    this.handleApplyButtonClick = this.handleApplyButtonClick.bind(this);
  }

  handleNumParticlesChange(e) {
    this.setState({
      numParticles: e.target.value
    });
  }

  handleSensorDistVarChange(e) {
    this.setState({
      sensorDistVar: e.target.value
    });
  }

  handleSensorAngVarChange(e) {
    this.setState({
      sensorAngVar: e.target.value
    });
  }

  handleApplyButtonClick() {
    if (
      this.props.connected == "connected" &&
      this.getNumParticlesValidationState(undefined) != "error" &&
      this.getSensorAngVarValidationState(undefined) != "error" &&
      this.getSensorDistVarValidationState(undefined) != "error"
    ) {
      var nParticles = this.DEFAULT_NUM_PARTICLES;
      if (this.state.numParticles != "") {
        nParticles = parseFloat(this.state.numParticles);
      }
      var sDistVar = this.DEFAULT_DIST_VAR;
      if (this.state.sensorDistVar != "") {
        sDistVar = parseFloat(this.state.sensorDistVar);
      }
      var sAngVar = this.DEFAULT_ANG_VAR;
      if (this.state.sensorAngVar != "") {
        sAngVar = parseFloat(this.state.sensorAngVar);
      }

      const applyMsg = {
        msgType: "slamSettings",
        msg: {
          numParticles: nParticles,
          sensorDistVar: sDistVar,
          sensorAngVar: sAngVar
        }
      };
      this.props.onCtrlMsg(applyMsg);
    }
  }

  getNumParticlesValidationState(includeMsg) {
    var validity = null;
    var msg = null;
    if (
      Validator.isInt(this.state.numParticles, {
        min: 1,
        max: this.MAX_PARTICLES / 2
      })
    ) {
      validity = "success";
    } else if (
      Validator.isInt(this.state.numParticles, {
        min: 1 + this.MAX_PARTICLES / 2,
        max: this.MAX_PARTICLES
      })
    ) {
      validity = "warning";
      msg =
        "A large number of particles may result in diminished localization returns";
    } else if (Validator.isInt(this.state.numParticles)) {
      validity = "error";
      msg = "An integer between 1 and " + this.MAX_PARTICLES + " is required";
    } else if (this.state.numParticles != "") {
      validity = "error";
      msg = "A valid integer is required";
    }

    if (includeMsg == true) {
      return {
        validity: validity,
        msg: msg
      };
    } else {
      return validity;
    }
  }

  getSensorDistVarValidationState(includeMsg) {
    var validity = null;
    var msg = null;
    if (
      Validator.isFloat(this.state.sensorDistVar, {
        min: 0
      })
    ) {
      validity = "success";
    } else if (Validator.isFloat(this.state.sensorDistVar)) {
      validity = "error";
      msg = "A positive number is required";
    } else if (this.state.sensorDistVar != "") {
      validity = "error";
      msg = "A valid postive number is required";
    }

    if (includeMsg == true) {
      return {
        validity: validity,
        msg: msg
      };
    } else {
      return validity;
    }
  }

  getSensorAngVarValidationState(includeMsg) {
    var validity = null;
    var msg = null;
    if (
      Validator.isFloat(this.state.sensorAngVar, {
        min: 0
      })
    ) {
      validity = "success";
    } else if (Validator.isFloat(this.state.sensorAngVar)) {
      validity = "error";
      msg = "A positive number is required";
    } else if (this.state.sensorAngVar != "") {
      validity = "error";
      msg = "A valid positive number is required";
    }

    if (includeMsg == true) {
      return {
        validity: validity,
        msg: msg
      };
    } else {
      return validity;
    }
  }

  renderFeedback({ validity, msg }) {
    return validity == "error" ? (
      <Form.Control.Feedback type="invalid">{msg}</Form.Control.Feedback>
    ) : (
      msg && (
        <Form.Text className="d-block text-warning-emphasis">{msg}</Form.Text>
      )
    );
  }

  render() {
    const numPartValidity = this.getNumParticlesValidationState(true);
    const sensorDistVarValidity = this.getSensorDistVarValidationState(true);
    const sensorAngVarValidity = this.getSensorAngVarValidationState(true);

    return (
      <form>
        <Form.Group controlId="numParticlesForm" className="mb-3">
          <Form.Label>Number of Particles</Form.Label>
          <Form.Control
            type="text"
            isValid={numPartValidity.validity == "success"}
            isInvalid={numPartValidity.validity == "error"}
            value={this.state.numParticles}
            placeholder={String(this.DEFAULT_NUM_PARTICLES)}
            aria-describedby="numParticlesHelp"
            onChange={this.handleNumParticlesChange}
          />
          {this.renderFeedback(numPartValidity)}
          <Form.Text id="numParticlesHelp">
            1 to {this.MAX_PARTICLES}, default: {this.DEFAULT_NUM_PARTICLES}
          </Form.Text>
        </Form.Group>
        <Form.Group controlId="sensorDistVarForm" className="mb-3">
          <Form.Label>Hypothetical sensor distance variance</Form.Label>
          <Form.Control
            type="text"
            isValid={sensorDistVarValidity.validity == "success"}
            isInvalid={sensorDistVarValidity.validity == "error"}
            value={this.state.sensorDistVar}
            placeholder={String(this.DEFAULT_DIST_VAR)}
            aria-describedby="sensorDistVarHelp"
            onChange={this.handleSensorDistVarChange}
          />
          {this.renderFeedback(sensorDistVarValidity)}
          <Form.Text id="sensorDistVarHelp">
            Default: {this.DEFAULT_DIST_VAR} units
          </Form.Text>
        </Form.Group>
        <Form.Group controlId="sensorAngVarForm" className="mb-3">
          <Form.Label>Hypothetical sensor angle variance</Form.Label>
          <Form.Control
            type="text"
            isValid={sensorAngVarValidity.validity == "success"}
            isInvalid={sensorAngVarValidity.validity == "error"}
            value={this.state.sensorAngVar}
            placeholder={String(this.DEFAULT_ANG_VAR)}
            aria-describedby="sensorAngVarHelp"
            onChange={this.handleSensorAngVarChange}
          />
          {this.renderFeedback(sensorAngVarValidity)}
          <Form.Text id="sensorAngVarHelp">
            Default: {this.DEFAULT_ANG_VAR} radians
          </Form.Text>
        </Form.Group>
        <ButtonToolbar className="gap-2">
          <ButtonGroup>
            <Button
              size="sm"
              variant="outline-secondary"
              onClick={this.props.openHelpModal}
            >
              <i className="bi bi-question-circle-fill" /> What do these
              settings do?
            </Button>
          </ButtonGroup>
          <ButtonGroup>
            <Button
              size="sm"
              variant="primary"
              onClick={this.handleApplyButtonClick}
            >
              <i className="bi bi-check-lg" /> Apply
            </Button>
          </ButtonGroup>
        </ButtonToolbar>
      </form>
    );
  }
}

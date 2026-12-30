import React from "react";
import { Button } from "react-bootstrap";

type Props = {
  running: boolean;
  onClick: (event: React.MouseEvent) => void;
};

type State = {};

export class StartButton extends React.Component<Props, State> {
  constructor(props) {
    super(props);
  }

  render() {
    var button;
    if (this.props.running) {
      button = (
        <Button size="sm" variant="warning" onClick={this.props.onClick}>
          <i className="bi bi-pause-fill" /> Pause
        </Button>
      );
    } else {
      button = (
        <Button size="sm" variant="success" onClick={this.props.onClick}>
          <i className="bi bi-play-fill" /> Start
        </Button>
      );
    }
    return button;
  }
}

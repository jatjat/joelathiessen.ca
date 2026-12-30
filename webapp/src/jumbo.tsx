import React from "react";
import { Link } from "react-router";

export class Jumbo extends React.Component {
  render() {
    return (
      <div className="p-5 mb-4 bg-body-tertiary rounded-3">
        <h1 className="display-5 fw-bold">Welcome!</h1>
        <p className="fs-4">
          I, Joel Thiessen, am a software developer based near Winnipeg,
          Manitoba. You can check out one of my projects, a self-locating-robot
          simulation, right <Link to={"/robots"}>here</Link>.
        </p>
        <p>
          <Link to="/robots" className="btn btn-primary">
            Show me!
          </Link>
        </p>
      </div>
    );
  }
}

import React from "react";
import { TopBar } from "./topBar";

export class App extends React.Component<React.PropsWithChildren> {
  render() {
    return (
      <div>
        <div>
          <TopBar />
        </div>
        {this.props.children}
      </div>
    );
  }
}

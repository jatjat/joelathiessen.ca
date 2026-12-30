import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter as Router, Route, Routes } from "react-router";
import { About } from "./about";
import { Resume } from "./resume";
import { Robots } from "./robots";
import { MainGrid } from "./mainGrid";
import { App } from "./app";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.min.css";

class Root extends React.Component {
  render() {
    return (
      <Router>
        <div>
          <App />
          <Routes>
            <Route path="/" element={<MainGrid />} />
            <Route path="/resume" element={<Resume />} />
            <Route path="/robots" element={<Robots />} />
            <Route path="/about" element={<About />} />
          </Routes>
        </div>
      </Router>
    );
  }
}

createRoot(document.getElementById("app")).render(<Root />);

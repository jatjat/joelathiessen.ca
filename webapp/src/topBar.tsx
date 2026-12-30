import React from "react";
import { Container, Navbar, Nav } from "react-bootstrap";
import { NavLink } from "react-router";

export class TopBar extends React.Component {
  render() {
    return (
      <Navbar expand="md" className="mb-4 border-bottom bg-body-tertiary">
        <Container>
          <Navbar.Brand href="#">Joel Thiessen's Website</Navbar.Brand>
          <Navbar.Toggle />
          <Navbar.Collapse>
            <Nav className="me-auto">
              <Nav.Link as={NavLink} to="/robots">
                FastSLAM Demo
              </Nav.Link>
              <Nav.Link as={NavLink} to="/resume">
                Resume
              </Nav.Link>
            </Nav>
            <Nav>
              <Nav.Link as={NavLink} to="/about">
                About
              </Nav.Link>
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>
    );
  }
}

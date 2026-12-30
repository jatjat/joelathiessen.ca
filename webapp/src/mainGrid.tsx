import React from "react";
import { Container, Row, Col } from "react-bootstrap";
import { Jumbo } from "./jumbo";
import { Main } from "./main";

export class MainGrid extends React.Component {
  render() {
    return (
      <Container>
        <Row>
          <Col xs={12} lg={9}>
            <Jumbo />
          </Col>
          <Col xs={12} lg={9}>
            <Main />
          </Col>
        </Row>
      </Container>
    );
  }
}

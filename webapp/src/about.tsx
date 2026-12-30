import React from "react";
import { Card, Container, Image, Row, Col } from "react-bootstrap";

export class About extends React.Component {
  render() {
    return (
      <Container>
        <Row>
          <Col xs={12} lg={9}>
            <Card body>
              <Row>
                <Col xs={4}>
                  <Image src="img/JoelThiessenPhotoSmall.jpeg" rounded fluid />
                </Col>
                <Col xs={8}>
                  <Card body>
                    About this website: it's mostly for projects I think are
                    cool, and my resume.
                    <br />
                    <br /> About me: I enjoy reading, robotics, and creating
                    things.
                  </Card>
                </Col>
              </Row>
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }
}

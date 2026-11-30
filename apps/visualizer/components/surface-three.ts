/**
 * The parts of three.js the value surface uses, and nothing else. SurfaceView imports this module
 * lazily, and naming each class lets the bundler leave the rest of three.js out of that chunk.
 */
export {
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

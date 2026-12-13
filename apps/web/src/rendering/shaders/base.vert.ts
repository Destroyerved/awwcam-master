export const baseVertexShader = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;

uniform vec2 u_uvScale;
uniform vec2 u_uvOffset;

out vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  vec2 scale = length(u_uvScale) > 0.0001 ? u_uvScale : vec2(1.0, 1.0);
  v_texCoord = (a_texCoord - 0.5) * scale + 0.5 + u_uvOffset;
}
`;


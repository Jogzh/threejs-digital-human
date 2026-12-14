import { DepthTexture, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Trace the silhouette and the back side of depth breaks (e.g. a sleeve over
// the hair) in one pass. Painted lines on the same surface keep their colour.
export function createWhaleInk() {
  const target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1), samples: 4 })
  const size = new Vector2()
  const uniforms = {
    paint: { value: target.texture },
    depth: { value: target.depthTexture },
    offset: { value: new Vector2() },
    depthRange: { value: 1 },
  }
  const quad = new FullScreenQuad(new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    vertexShader: `
      varying vec2 texCoord;
      void main() {
        texCoord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 texCoord;
      uniform sampler2D paint, depth;
      uniform vec2 offset;
      uniform float depthRange;
      float edge(vec2 stepUV, float z) {
        float nearZ = texture2D(depth, texCoord + offset * stepUV).r;
        return smoothstep(.065, .20, (z - nearZ) * depthRange);
      }
      void main() {
        vec4 fill = texture2D(paint, texCoord);
        float z = texture2D(depth, texCoord).r;
        float count = edge(vec2(1., 0.), z) + edge(vec2(-1., 0.), z)
          + edge(vec2(0., 1.), z) + edge(vec2(0., -1.), z)
          + edge(vec2(.707, .707), z) + edge(vec2(-.707, .707), z)
          + edge(vec2(.707, -.707), z) + edge(vec2(-.707, -.707), z);
        float stroke = smoothstep(0., 3., count);
        vec3 ink = vec3(.008, .007, .029);
        // Multisampled boundary pixels can contain both the model and the
        // transparent background. Fill the uncovered samples with ink too.
        float alpha = min(1., 4. * fill.a + stroke);
        vec3 rgb = mix(fill.rgb, ink * fill.a, .78 * stroke * fill.a) + ink * (alpha - fill.a);
        gl_FragColor = vec4(rgb / max(.001, alpha), alpha);
        #include <colorspace_fragment>
        #include <premultiplied_alpha_fragment>
      }`,
  }))

  function render(renderer, scene, camera) {
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x, size.y)
    const width = Math.max(1, 0.015 * size.y * camera.zoom / (camera.top - camera.bottom))
    uniforms.offset.value.set(width / size.x, width / size.y)
    uniforms.depthRange.value = camera.far - camera.near
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }

  function dispose() {
    target.dispose()
    quad.material.dispose()
    quad.dispose()
  }
  return { render, dispose }
}

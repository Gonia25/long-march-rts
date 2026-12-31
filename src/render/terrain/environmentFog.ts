/**
 * Orthographic zoom also moves the eye up to several hundred units away.
 * Limit haze over foreground terrain so close shadow detail survives the
 * warm colour grade, and tree lines stay legible on the strategic camera.
 */
export function environmentFog(shader: string): string {
  return shader.replace("#include <fog_fragment>", `
    #if defined(USE_FOG) && defined(FOG_EXP2)
      // Match the toe used by the painted roofs and figures. Keep the
      // near plane neutral and let skylight collect at the far tree line.
      // Orthographic zoom moves the eye, so bound the optical distance.
      float haze = fogDensity * clamp(vFogDepth, 48., 123.);
      float density = min(.12,haze*haze*.52);
      vec3 air = fogColor * vec3(.088,.111,.143);
      gl_FragColor.rgb = vec3(.036) + mix(gl_FragColor.rgb, air, density);
    #else
      #include <fog_fragment>
    #endif
  `);
}

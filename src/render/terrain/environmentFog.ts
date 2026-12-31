/**
 * Orthographic zoom also moves the eye up to several hundred units away.
 * Limit haze over foreground terrain so close shadow detail survives the
 * warm colour grade, and tree lines stay legible on the strategic camera.
 */
export function environmentFog(shader: string): string {
  return shader.replace("#include <fog_fragment>", `
    #if defined(USE_FOG) && defined(FOG_EXP2)
      // A restrained aerial perspective. Keep the dark seams between
      // leaves, stones and ground legible against the mid-tone meadow.
      float haze = fogDensity * clamp(vFogDepth, 71., 92.);
      vec3 air = fogColor * vec3(.91,.83,1.19);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, air, 1. - exp(-haze*haze));
    #else
      #include <fog_fragment>
    #endif
  `);
}

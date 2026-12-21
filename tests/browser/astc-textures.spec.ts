import {expect,test} from '@playwright/test';
/** Every opaque DXT1 raster of the start package, sampled by the GPU as it is stored and as the ASTC a phone is sent
 * (astc.ts), level by level: the driver's own decoders have to agree. */
test('the GPU reads a phone’s ASTC rasters as it reads the DXT1 they were made from',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const load=(path:string)=>import(/* @vite-ignore */path);
  const [{readScenePack},{dxt1ToAstc,opaqueDxt1},{decodeDxt,decodeDxt1To5551}]=await Promise.all([load('/src/assets/scenePack.ts'),load('/src/assets/astc.ts'),load('/src/assets/dxt.ts')]);
  const gl=document.createElement('canvas').getContext('webgl2')!,s3tc=gl.getExtension('WEBGL_compressed_texture_s3tc'),astc=gl.getExtension('WEBGL_compressed_texture_astc');
  if(!s3tc||!astc)return undefined;
  const shader=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);return s;},program=gl.createProgram()!;
  gl.attachShader(program,shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1);}'));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;uniform sampler2D map;out vec4 color;void main(){color=texelFetch(map,ivec2(gl_FragCoord.xy),0);}'));
  gl.linkProgram(program);gl.useProgram(program);gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
  const read=(format:number,data:Uint8Array,w:number,h:number)=>{
   const target=gl.createTexture()!,map=gl.createTexture()!;
   gl.bindTexture(gl.TEXTURE_2D,target);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
   gl.bindTexture(gl.TEXTURE_2D,map);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);gl.compressedTexSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,format,data);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLE_STRIP,0,3);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   gl.deleteTexture(target);gl.deleteTexture(map);return pixels;
  };
  const pack=await readScenePack('/play/world-start.scene.bin'),seen=new Set<string>(),out={levels:0,opaque:0,texels:0,worst:0,far:0,error:0,ms:{astc:0,scan:0,rgba5551:0}};
  for(const part of pack.parts)for(const texture of part.textures??[]){
   if(texture.compressed!=='DXT1'||seen.has(texture.name))continue;seen.add(texture.name);
   for(const mip of texture.mips){
    const bytes=new Uint8Array(mip.data.buffer,mip.data.byteOffset,mip.data.byteLength);out.levels++;
    let at=performance.now();const opaque=opaqueDxt1(bytes,mip.width,mip.height);out.ms.scan+=performance.now()-at;if(!opaque)continue;
    at=performance.now();const blocks=dxt1ToAstc(bytes,mip.width,mip.height);out.ms.astc+=performance.now()-at;
    at=performance.now();decodeDxt1To5551(bytes,mip.width,mip.height);out.ms.rgba5551+=performance.now()-at;
    // WebGL refuses S3TC a first level that is not whole blocks: the small mips are compared with the game's decoder.
    const a=mip.width%4||mip.height%4?decodeDxt(bytes,mip.width,mip.height,'DXT1'):read(s3tc.COMPRESSED_RGBA_S3TC_DXT1_EXT,bytes,mip.width,mip.height),b=read(astc.COMPRESSED_RGBA_ASTC_4x4_KHR,blocks,mip.width,mip.height);
    out.opaque++;out.texels+=mip.width*mip.height;
    for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>out.worst)out.worst=d;if(d>2)out.far++;}
   }
  }
  out.error=gl.getError();return out;
 });
 test.skip(!result,'The context has no S3TC or no ASTC to compare.');
 console.log('ASTC '+JSON.stringify(result));
 expect(result!.error).toBe(0);expect(result!.opaque).toBeGreaterThan(100);
 // The two formats' own roundings of a third and two thirds.
 expect(result!.worst).toBeLessThanOrEqual(3);
});

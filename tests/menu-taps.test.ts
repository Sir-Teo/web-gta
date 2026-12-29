import {expect,test} from 'vitest';
import {MENU_TYPE_DEFAULT,MENU_TYPE_GRID,ScmMenus} from '../src/engine/ScmMenus';
import {layoutMenu,menuItemAt} from '../src/ui/nativeHudMenus';
/** A touch screen's tap on a script menu finds the line layoutMenu drew there: each row's text top and the 16 below it,
 * across the box; under headers the rows start lower; a grid's cells are its column width square. */
test('a tap finds the menu line drawn under it, and nothing outside the box',()=>{
 for(const header of [undefined,'HEAD']){
  const menus=new ScmMenus(),id=menus.create(MENU_TYPE_DEFAULT,'T',29,145,180,1,true,true,0);
  menus.insertMenu(id,0,header,['A','B','C']);
  const menu=menus.menus[id]!,rows=layoutMenu(menu,true,key=>key).texts.filter(t=>!t.header);
  expect(rows).toHaveLength(3);
  for(const [row,t] of rows.entries()){expect(menuItemAt(menu,t.x+5,t.y+1)).toBe(row);expect(menuItemAt(menu,t.x+5,t.y+15)).toBe(row);}
  expect(menuItemAt(menu,rows[0].x,rows[0].y-1)).toBeUndefined();expect(menuItemAt(menu,rows[2].x,rows[2].y+16)).toBeUndefined();
  expect(menuItemAt(menu,menu.x-1,rows[1].y+5)).toBeUndefined();expect(menuItemAt(menu,menu.x+180+21,rows[1].y+5)).toBeUndefined();
 }
 const menus=new ScmMenus(),id=menus.create(MENU_TYPE_GRID,undefined,0,0,20,4,true,true,0),grid=menus.menus[id]!;
 // Cell (column 1, row 2 down) is index 2*4+1, as layoutMenu counts them.
 expect(menuItemAt(grid,25,45)).toBe(9);expect(menuItemAt(grid,85,5)).toBeUndefined();
});

test.each(['BCOU_80','BCOU_81','BCOU_82','PIMP_70'])('touch mission payouts show three rows clear of the gauges (%s)',title=>{
 const menus=new ScmMenus(),id=menus.create(MENU_TYPE_DEFAULT,title,31,80,title==='PIMP_70'?89:99,2,false,true,1);
 menus.insertMenu(id,0,'BCOU_21',['BCOU_22','BCOU_23','BCOU_24']);
 for(let row=0;row<3;row++)menus.insertOneMenuItemWithNumber(id,1,row,'DOLLAR',100*(row+1),-1);
 if(title==='PIMP_70')menus.insertOneMenuItemWithNumber(id,1,1,'PIMP_75',2,-1);
 const menu=menus.menus[id]!,text=(key:string,n:number)=>key==='DOLLAR'?'$'+n:key==='PIMP_75'?'X '+n:key;
 for(const [width,height] of [[844,390],[568,320],[480,320],[320,568],[375,667],[390,844],[414,896],[1024,768]]){
  const draw=layoutMenu(menu,true,text,undefined,{width,height}),box=draw.box!;
  expect(box.title).toBeUndefined();
  expect(draw.texts.map(t=>t.text)).toEqual(['BCOU_22','$100','BCOU_23',title==='PIMP_70'?'2':'$200','BCOU_24','$300']);
  const left=box.x*width/640,right=(box.x+box.width)*width/640;
  const top=box.y*height/448,bottom=(box.y+box.height)*height/448;
  if(width>height){
   expect(left).toBeGreaterThan(20+Math.min(116,height*.24)+8); // Radar
   expect(right).toBeLessThan(width*.954-(width<=900?169:230)); // Clock and cash
   // Even at 137 pixels apiece, both bars clear the panel on one axis.
   const barsLeft=width*.954-(width<=900?50:71)-279;
   expect(bottom<height*.043+64||right<barsLeft).toBe(true);
  }else if(height<780){
   expect(top).toBeGreaterThan(height*.43+45);
   expect(bottom).toBeLessThan(height-50);
  }else{
   expect(top).toBeGreaterThan(height*.043+125);
   expect(bottom).toBeLessThan(height*.43-45);
  }
 }
 const desktop=layoutMenu(menu,true,text);
 if(title==='PIMP_70')expect(desktop.texts.map(t=>t.text)).toContain('X 2');
 expect(desktop.box).toMatchObject({title,x:31,y:80});
 expect(desktop.texts[0]).toMatchObject({text:'BCOU_21',header:true});
});

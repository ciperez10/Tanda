import {isGTIN,sameBarcode} from './barcode.js';
import {convertLabelMass,knownAmount,labelBasis,labelText,nutrients,sameBasis} from './nutrition-label.js';

const origin='https://world.openfoodfacts.org';
const fields='code,product_name_es,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,product_quantity_unit,servings_per_package,nutriments';
const text=(value,length)=>typeof value==='string'?value.trim().replace(/\s+/g,' ').slice(0,length):'';
const amount=value=>{
  if(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim()))value=Number(value);
  return knownAmount(value)?value:null;
};
function massUnit(unit){
  const value=labelText(unit);
  return value==='g'?'grams':value==='ml'?'ml':null;
}

export function catalogNutrition(product){
  const values=product.nutriments??{};
  const size=text(product.serving_size,100);
  const quantity=amount(product.serving_quantity), quantityUnit=massUnit(product.serving_quantity_unit);
  const measured=quantity>0&&quantityUnit?{measureAmount:quantity,measureUnit:quantityUnit}:null;
  const parsed=labelBasis(size)??(measured&&['en','es'].map(language=>labelBasis(size,language)).find(basis=>sameBasis(basis,measured)));
  const servingBasis=parsed&&parsed.measureUnit!=='servings'?parsed:measured??parsed;
  const liquid=servingBasis?.measureUnit==='ml'||massUnit(product.product_quantity_unit)==='ml';
  const reference=(suffix,basis,serving,pack)=>{
    const row=(name,value)=>({name,value});
    const result=[], declared={};
    for(const [id,,unit,key] of nutrients){
      if(!key||values[key+'_unit']==='%')continue;
      let value=amount(values[key+suffix]);
      if(id==='kcal'){
        if(value==null){
          const kj=amount(values['energy-kj'+suffix]);
          if(kj!=null)value=Math.round(kj/4.184);
        }
      }else if(id==='vitA'){
        const micrograms=convertLabelMass(value,'g','µg');
        if(micrograms!=null)declared[id]=micrograms+' µg';
        continue;
      }else value=convertLabelMass(value,'g',unit);
      if(value!=null)result.push(row(id,value));
    }
    const folate=convertLabelMass(amount(values['vitamin-b9'+suffix]??values['folates'+suffix]),'g','µg');
    if(folate!=null&&values['vitamin-b9_unit']!=='%'&&values.folates_unit!=='%')declared.folate=folate+' µg';
    if(result.length||Object.keys(declared).length){
      result.unshift(row('serving',serving));
      if(pack>0)result.push(row('pack',pack));
      return {fields:result,basis,declared};
    }
    return null;
  };
  const serving=parsed&&(!measured||sameBasis(parsed,servingBasis))?size:
    measured?[parsed?size:'',quantity+' '+(quantityUnit==='ml'?'ml':'g')].filter(Boolean).join(' · '):size;
  const portion=servingBasis&&reference('_serving',servingBasis,serving,amount(product.servings_per_package));
  if(portion?.fields.some(field=>field.name==='kcal'))return portion;
  const unit=liquid?'ml':'g', basis={measureAmount:100,measureUnit:liquid?'ml':'grams'};
  const standard=reference('_100g',basis,'100 '+unit,null);
  if(standard?.fields.some(field=>field.name==='kcal'))return standard;
  return portion??standard??{fields:[]};
}

export async function lookupProduct(code){
  if(!isGTIN(code))return null;
  const compact=code.replace(/^0+/,'');
  const alternate=compact.padStart(compact.length<=8?8:13,'0');
  const variants=new Set([code,alternate].filter(value=>isGTIN(value)&&sameBarcode(value,code)));
  const abort=new AbortController(), deadline=setTimeout(()=>abort.abort(),6000);
  try{
    for(const candidate of variants){
      const url=new URL('/api/v2/product/'+candidate+'.json',origin);
      url.searchParams.set('fields',fields);
      const response=await fetch(url,{credentials:'omit',redirect:'error',signal:abort.signal,
        headers:{'X-User-Agent':'Tanda Gym Diary (https://tanda-diario-de-gimnasio.ciperez.chatgpt.site)'}});
      if(response.status===404)continue;
      if(!response.ok)throw new Error('Catálogo temporalmente no disponible.');
      const data=await response.json(), product=data.product;
      const matchedCode=String(product?.code??data.code??'');
      if(data.status!==1||!product||!sameBarcode(matchedCode,code))continue;
      return {name:text(product.product_name_es,100)||text(product.product_name,100),brand:text(product.brands,100),
        url:origin+'/product/'+matchedCode,...catalogNutrition(product)};
    }
    return null;
  }finally{clearTimeout(deadline);}
}

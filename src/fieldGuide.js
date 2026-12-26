// Match static copy while the English controls still have their original
// values. Only touch text nodes, never replace a live input, icon or listener.
function copyNodes(root){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  const nodes=[]
  for(let node; (node=walker.nextNode());){
    if(node.data.trim() && !node.parentElement.closest(
      '.pickerGuide,[data-credit],#projectLicence pre,svg,#rangeLabel,.mixRow b,#loadSamples option:not([value="1"])'
    )) nodes.push(node)
  }
  return nodes
}
export function wireFieldGuide(){
  const manual=document.getElementById('manual')
  const button=document.getElementById('docLang')
  const translated=document.getElementById('frManual').content
  const pairs=[]
  for(const page of manual.querySelectorAll('.page')){
    const en=copyNodes(page), fr=copyNodes(translated.getElementById(page.id))
    if(en.length!==fr.length || en.some((n,i)=>n.parentElement.tagName!==fr[i].parentElement.tagName)){
      console.error('Field guide translation mismatch',page.id,en.length,fr.length)
      button.hidden=true
      return
    }
    for(const [index,node] of en.entries())
      if(node.data!==fr[index].data)pairs.push([node,node.data,fr[index].data])
  }
  for(const el of manual.querySelectorAll('[data-fr-label]')){
    pairs.push([el.firstChild,el.firstChild.data,el.dataset.frLabel])
  }
  function select(french){
    for(const [node,en,fr] of pairs)node.data=french?fr:en
    for(const nav of manual.querySelectorAll('.pickerGuide nav'))
      nav.setAttribute('aria-label',nav.previousElementSibling.textContent)
    manual.querySelector('.dtitle .exit').setAttribute('aria-label',french?'Fermer':'Close')
    manual.lang=french?'fr-CA':'en-CA'
    button.lang=french?'en-CA':'fr-CA'
    button.textContent=french?'English':'Français'
  }
  // Follow the site entry page, keeping the choice local to this Help panel.
  select(document.referrer.startsWith(location.origin+'/fr/'))
  button.onclick=()=>{
    select(manual.lang!=='fr-CA')
    syncHelpDocuments()
  }
}

// The offline tab owns both documents, so flipping languages does not
// require a server or access to the opener. Keep anchors and report hashes
// inside the document. A file-backed blob cannot always navigate to a hash.
function offlineTab(pages){
  const frame=document.querySelector('iframe')
  function display(french,section=''){
    frame.onload=()=>{
      const doc=frame.contentDocument
      document.title=frame.title=doc.title
      document.documentElement.lang=doc.documentElement.lang
      for(const a of doc.querySelectorAll('a[href^="/"]:not([data-lang-switch])')){
        a.href='https://lysergikproductions.com'+a.getAttribute('href')
        a.target='_blank'
        a.rel='noopener noreferrer'
      }
      doc.addEventListener('click',event=>{
        const link=event.target.closest('a')
        if(!link)return
        if(link.hasAttribute('data-lang-switch')){
          event.preventDefault()
          display(!french,doc.location.hash)
        }else if(link.getAttribute('href')?.startsWith('#')){
          event.preventDefault()
          doc.getElementById(link.hash.slice(1))?.scrollIntoView()
        }
      })
      if(section==='#plug')doc.querySelector('[data-test="plug"]')?.click()
    }
    const bytes=Uint8Array.from(atob(pages[+french]),c=>c.charCodeAt(0))
    frame.srcdoc=new TextDecoder().decode(bytes)
  }
  display(location.hash==='#fr')
}

const urls=new WeakMap()
export function syncHelpDocuments(){
  const french=document.getElementById('manual').lang==='fr-CA'
  const served=/^https?:$/.test(location.protocol) && /^\/reachlab\/(index\.html)?$/.test(location.pathname)
  for(const a of document.querySelectorAll('.pickerGuide [data-path]')){
    if(served){
      a.href=(french?'/fr':'')+'/reachlab/'+a.dataset.path
    }else{
      if(!urls.has(a)){
        const page='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ReachLab</title>'+
          '<style>html,body,iframe{display:block;width:100%;height:100%;border:0;margin:0}</style><iframe title="ReachLab"></iframe>'+
          '<script>('+offlineTab.toString()+')('+JSON.stringify([a.dataset.embedded,a.dataset.fr])+')<\/script>'
        urls.set(a,URL.createObjectURL(new Blob([page],{type:'text/html;charset=utf-8'})))
      }
      a.href=urls.get(a)+(french?'#fr':'#en')
    }
    a.hreflang=french?'fr-CA':'en-CA'
    delete a.dataset.embedded
    delete a.dataset.fr
  }
}

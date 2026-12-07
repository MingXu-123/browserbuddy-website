(function(){
const t={
en:{nav_features:"Features",nav_how:"How it works",nav_faq:"FAQ",nav_download:"Get the app ↗",eyebrow:"A desktop browser agent for macOS",hero_title:'Your browser,<br><em>on autopilot.</em>',hero_desc:"Give BrowserBuddy a goal in plain language. It can navigate websites, handle repetitive steps, and bring the useful results back to you.",hero_primary:"Get BrowserBuddy ↗",hero_secondary:"See how it works →",hero_proof:"Built for Mac. Made for the way you work.",strip_text:"The web is full of busywork. Your browser can do more than display pages.",features_kicker:"A more capable browser workflow",features_title:'From “I need to…”<br><span>to “It’s taken care of.”</span>',features_desc:"BrowserBuddy helps bridge the gap between knowing what you want and doing all the little steps it takes to get there.",how_title:'You set the direction.<br><span>BrowserBuddy handles the steps.</span>',download_title:'Give your browser<br><span>a helping hand.</span>',download_desc:"BrowserBuddy is a desktop app for Mac. A one-time purchase — no subscription. The installer will be available after checkout is enabled.",download_button:"Get BrowserBuddy ↗",purchase_meta:"One-time purchase · $1 USD · No subscription · Checkout setup in progress",install_title:"First time installing?",install_desc:"If macOS blocks an app that you have independently verified came from the official BrowserBuddy download, open System Settings → Privacy & Security and choose Open Anyway. Only do this for a trusted copy.",faq_q1:"What is BrowserBuddy?",faq_a1:"BrowserBuddy is a macOS desktop browser agent that helps carry out web tasks from plain-language goals.",faq_q2:"Does it run on my Mac?",faq_a2:"BrowserBuddy is designed as a Mac desktop app. Check the release notes for the currently supported macOS versions.",faq_q3:"Why does macOS show a security warning?",faq_a3:"An app distributed outside the Mac App Store may show a Gatekeeper warning if it is not signed and notarized. Only override the warning if you have verified the installer came from the official source.",faq_q4:"Is BrowserBuddy on the Mac App Store?",faq_a4:"No. BrowserBuddy is distributed directly from this website. Direct distribution and Mac App Store distribution have different Apple signing and review requirements.",footer_tagline:"Your browser, on autopilot.",toast_download:"The installer is not published yet. Please check back soon.",toast_checkout_unavailable:"Checkout is being configured. Please check back soon.",toast_checkout_error:"Checkout could not be loaded. Please try again shortly.",menu_open:"Open menu",menu_close:"Close menu"},
zh:{nav_features:"产品功能",nav_how:"工作方式",nav_faq:"常见问题",nav_download:"获取应用 ↗",eyebrow:"为 macOS 打造的桌面浏览器 Agent",hero_title:'让浏览器，<br><em>自动帮你做事。</em>',hero_desc:"用自然语言告诉 BrowserBuddy 你的目标。它可以浏览网站、处理重复步骤，并把有用的结果带回给你。",hero_primary:"获取 BrowserBuddy ↗",hero_secondary:"了解它如何工作 →",hero_proof:"专为 Mac 打造，融入你的工作方式。",strip_text:"网络世界充满重复劳动。浏览器不应该只能展示网页。",features_kicker:"更高效的浏览器工作流",features_title:'从“我需要做……”<br><span>到“已经帮你处理好了”。</span>',features_desc:"BrowserBuddy 帮你把目标与执行连接起来，完成实现目标所需的一系列琐碎步骤。",how_title:'你来设定目标。<br><span>BrowserBuddy 负责执行步骤。</span>',download_title:'让你的浏览器<br><span>拥有得力助手。</span>',download_desc:"BrowserBuddy 是一款 Mac 桌面应用。一次性买断，不设订阅。支付功能开通后即可购买并下载安装包。",download_button:"获取 BrowserBuddy ↗",purchase_meta:"海外一次性买断 · $1 USD · 无订阅 · 支付功能准备中",install_title:"第一次安装？",install_desc:"如果 macOS 拦截了你已确认来自 BrowserBuddy 官方渠道的应用，请前往系统设置 → 隐私与安全性，选择“仍要打开”。仅对可信来源的安装包执行此操作。",faq_q1:"BrowserBuddy 是什么？",faq_a1:"BrowserBuddy 是一款 macOS 桌面浏览器 Agent，可以根据自然语言目标帮助你完成网页任务。",faq_q2:"它可以在我的 Mac 上运行吗？",faq_a2:"BrowserBuddy 是为 Mac 桌面设计的应用。请查看发行说明，确认当前支持的 macOS 版本。",faq_q3:"为什么 macOS 会显示安全警告？",faq_a3:"从 Mac App Store 以外分发、且未签名和公证的应用可能触发 Gatekeeper 警告。只有确认安装包来自官方渠道时才考虑手动放行。",faq_q4:"BrowserBuddy 已经上架 Mac App Store 了吗？",faq_a4:"没有。BrowserBuddy 通过本网站直接分发。官网分发与 Mac App Store 分发适用不同的苹果签名和审核要求。",footer_tagline:"让浏览器，自动帮你做事。",toast_download:"安装包尚未发布，请稍后再来查看。",toast_checkout_unavailable:"支付功能正在配置中，请稍后再试。",toast_checkout_error:"暂时无法打开支付页面，请稍后重试。",menu_open:"打开菜单",menu_close:"关闭菜单"}
};
let lang="en";const $=id=>document.getElementById(id);const toast=$("downloadToast");let toastTimer;
function showToast(msg){toast.textContent=msg;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),4200)}
function setLanguage(next){lang=next;document.documentElement.lang=lang==="zh"?"zh-CN":"en";document.querySelectorAll("[data-i18n]").forEach(el=>{const v=t[lang][el.dataset.i18n];if(v)el.innerHTML=v});$("languageToggle").textContent=lang==="en"?"中文":"EN";$("languageToggle").setAttribute("aria-label",lang==="en"?"切换到中文":"Switch to English");$("mobileMenuButton").setAttribute("aria-label",t[lang].menu_open)}
$("languageToggle").addEventListener("click",()=>setLanguage(lang==="en"?"zh":"en"));
const header=document.querySelector(".site-header");$("mobileMenuButton").addEventListener("click",()=>{const open=header.classList.toggle("menu-open");$("mobileMenuButton").setAttribute("aria-expanded",String(open));$("mobileMenuButton").setAttribute("aria-label",open?t[lang].menu_close:t[lang].menu_open)});
document.querySelectorAll(".desktop-nav a").forEach(a=>a.addEventListener("click",()=>header.classList.remove("menu-open")));
const paddleConfig=window.BROWSERBUDDY_PADDLE||{};
let paddleReady=false;
if(paddleConfig.checkoutEnabled&&paddleConfig.clientToken&&paddleConfig.priceId&&window.Paddle){
  try{
    window.Paddle.Initialize({
      token:paddleConfig.clientToken,
      eventCallback:function(event){
        if(event&&event.name==="checkout.error"){
          console.error("[BrowserBuddy Paddle checkout.error]",event);
        }
        if(event&&event.name==="checkout.warning"){
          console.warn("[BrowserBuddy Paddle checkout.warning]",event);
        }
        if(event&&event.name==="checkout.completed"&&event.data&&event.data.transaction_id){
          window.location.assign("/success.html?transaction_id="+encodeURIComponent(event.data.transaction_id));
        }
      }
    });
    paddleReady=true;
  }catch(error){
    console.error("Paddle initialization failed",error);
  }
}
document.querySelectorAll(".download-trigger,#mainDownloadButton").forEach(a=>{
  a.addEventListener("click",e=>{
    e.preventDefault();
    if(!paddleConfig.checkoutEnabled){
      showToast(t[lang].toast_checkout_unavailable);
      return;
    }
    if(!paddleReady){
      showToast(t[lang].toast_checkout_error);
      return;
    }
    try{
      window.Paddle.Checkout.open({
        items:[{priceId:paddleConfig.priceId,quantity:1}],
        settings:{
          displayMode:"overlay",
          theme:"dark",
          locale:lang==="zh"?"zh":"en"
        }
      });
    }catch(error){
      console.error("Paddle Checkout failed",error);
      showToast(t[lang].toast_checkout_error);
    }
  });
});
$("year").textContent=new Date().getFullYear();setLanguage("en");
})();
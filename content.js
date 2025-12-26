// inject auto booking button
function injectAutoBookingButton(){
  const title=document.querySelector(".title");
  if(!title) return;
  const btn=document.createElement("button");
  btn.textContent="🔥 自動檢查並訂課";
  btn.style.marginLeft="15px";
  btn.onclick=()=> startAutoBooking();
  title.appendChild(btn);
}

window.addEventListener("load",()=>{
  injectAutoBookingButton();
});

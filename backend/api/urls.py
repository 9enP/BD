from django.urls import path
from . import views as v

urlpatterns = [
    path('ya/', v.me),
    path('vhod/', v.do_login),
    path('vyhod/', v.do_logout),
    path('tablicy/', v.tables_meta),
    path('t/<str:table>/', v.table_list),
    path('t/<str:table>/<int:pk>/', v.table_row),
    path('t/<str:table>/<int:pk>/svyazi/', v.delete_preview),
    path('varianty/<str:table>/', v.options),
    path('klient/<int:pk>/', v.client_card),
    path('naryad/<int:pk>/', v.order_card),
    path('otchet/<str:name>/', v.report),
    path('poisk/', v.search),
    path('pr/klient-avto/', v.v_klient_avtomobil),
    path('pr/zakaz-info/', v.v_zakaz_info),
    path('pr/zakaz-info/<int:pk>/', v.v_zakaz_info_status),
    path('pr/stoimost/<int:pk>/', v.v_zakaz_stoimost),
    path('pr/vydannye/<str:view>/', v.v_vydannye),
    path('demo/inekciya/', v.demo_injection),
]
